#!/usr/bin/env python3
"""把朋友投到网站的照片，从 QQ 邮箱自动收下并挂上圣诞树。

运行环境：GitHub Actions（每小时一次）。也可以本地手动跑一次做测试。

流程：
  登录 IMAP（imap.qq.com）→ 找主题含「圣诞树投稿」的新邮件 → 取出图片附件
  → 压缩到页面能接受的体积 → 去重 → 写进 submissions.js → 提交推送

依赖：Pillow。
"""
import base64
import hashlib
import imaplib
import io
import json
import os
import re
import sys
from datetime import timezone, timedelta
from email import message_from_bytes
from email.header import decode_header, make_header
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SUBMISSIONS_JS = ROOT / "submissions.js"
ALBUM_JS = ROOT / "shared-album.js"
DATA_FILE = ROOT / "tools" / "submissions.json"
STATE_FILE = ROOT / "tools" / "state.json"

HOST = "imap.qq.com"
USER = os.environ.get("QQ_IMAP_USER", "1799738391@qq.com")
PASSWORD = os.environ.get("QQ_IMAP_PASS", "")

SUBJECT_KEY = "圣诞树投稿"
MAX_TOTAL = 60          # photos.js 的硬上限
MAX_SRC = 195000        # photos.js 要求 src.length < 200000
MAX_SIDE = 1280
SCAN_LIMIT = 400        # 每次只回看最近 400 封，避免拉全库
MIN_BYTES = 3000        # 太小的多半是签名图标

CST = timezone(timedelta(hours=8))


def log(message):
    print(message, flush=True)


def decode(value):
    if not value:
        return ""
    try:
        return str(make_header(decode_header(value)))
    except Exception:
        return str(value)


def load_json(path, default):
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def clean_name(text):
    text = re.sub(r"[<>\"']", "", text or "")
    return text.strip()[:100]


def count_base_photos():
    try:
        text = ALBUM_JS.read_text(encoding="utf-8", errors="ignore")
        return text.count("data:image/jpeg;base64,")
    except Exception:
        return 23


def encode_jpeg(image):
    """压到页面能接受的体积（data URI < MAX_SRC）。"""
    if image.mode not in ("RGB", "L"):
        image = image.convert("RGB")
    width, height = image.size
    scale = min(1.0, MAX_SIDE / float(max(width, height)))
    if scale < 1.0:
        image = image.resize((max(1, int(width * scale)), max(1, int(height * scale))), Image.LANCZOS)
    for quality in (84, 78, 72, 66, 60, 54, 48, 42):
        buffer = io.BytesIO()
        image.save(buffer, "JPEG", quality=quality, optimize=True, progressive=True)
        raw = buffer.getvalue()
        encoded = "data:image/jpeg;base64," + base64.b64encode(raw).decode("ascii")
        if len(encoded) < MAX_SRC:
            return encoded, raw
        if quality == 42:
            smaller = image.resize((max(1, int(image.size[0] * 0.8)), max(1, int(image.size[1] * 0.8))), Image.LANCZOS)
            buffer = io.BytesIO()
            smaller.save(buffer, "JPEG", quality=46, optimize=True)
            raw = buffer.getvalue()
            return "data:image/jpeg;base64," + base64.b64encode(raw).decode("ascii"), raw
    return None, None


def extract_images(message):
    """按 MIME 结构取图片附件，返回 [(字节, 原始文件名)]。"""
    found = []
    for part in message.walk():
        if part.get_content_maintype() == "multipart":
            continue
        disposition = (part.get("Content-Disposition") or "").lower()
        filename = decode(part.get_filename() or "")
        content_type = part.get_content_type()
        is_image = content_type in ("image/jpeg", "image/png", "image/webp")
        if not is_image and re.search(r"\.(jpe?g|png|webp)$", filename, re.I):
            is_image = True
        if not is_image:
            continue
        if "attachment" not in disposition and not filename:
            continue
        payload = part.get_payload(decode=True)
        if not payload or len(payload) < MIN_BYTES:
            continue
        found.append((payload, filename))
    return found


def main():
    if not PASSWORD:
        log("缺少 QQ_IMAP_PASS：请先在仓库 Secrets 里配置 QQ 邮箱授权码（不是登录密码）。")
        return 2

    state = load_json(STATE_FILE, {"messages": [], "hashes": []})
    known_messages = set(state.get("messages", []))
    known_hashes = set(state.get("hashes", []))
    records = load_json(DATA_FILE, [])
    base_count = count_base_photos()

    try:
        client = imaplib.IMAP4_SSL(HOST, 993)
        client.login(USER, PASSWORD)
    except imaplib.IMAP4.error as error:
        log("IMAP 登录失败：" + str(error) + "（常见原因：IMAP 服务未开启、授权码过期、被要求验证码）")
        return 3

    client.select("INBOX", readonly=True)
    typ, data = client.uid("SEARCH", None, "ALL")
    uids = (data[0].split() if data and data[0] else [])[-SCAN_LIMIT:]
    log(f"邮箱最近 {len(uids)} 封邮件，开始查找「{SUBJECT_KEY}」投稿。")

    added, skipped_dup, failed = [], 0, 0

    for uid in reversed(uids):  # 新的先处理
        typ, head = client.uid("FETCH", uid, "(BODY.PEEK[HEADER.FIELDS (SUBJECT MESSAGE-ID DATE)])")
        if typ != "OK" or not head or not head[0]:
            continue
        header = message_from_bytes(head[0][1])
        subject = decode(header.get("Subject"))
        if SUBJECT_KEY not in subject:
            continue
        message_id = (header.get("Message-ID") or "").strip() or f"uid-{uid.decode()}"
        if message_id in known_messages:
            continue

        typ, full = client.uid("FETCH", uid, "(BODY.PEEK[])")
        if typ != "OK" or not full or not full[0]:
            failed += 1
            continue
        message = message_from_bytes(full[0][1])

        nickname = subject.split("·")[1].strip() if "·" in subject else ""
        nickname = clean_name(nickname) or "朋友"
        try:
            sent = header.get("Date")
            from email.utils import parsedate_to_datetime
            stamp = parsedate_to_datetime(sent).astimezone(CST)
        except Exception:
            stamp = None
        label = stamp.strftime("%m-%d %H:%M") if stamp else ""

        images = extract_images(message)
        log(f"  · {subject} → 附件 {len(images)} 张")

        for index, (payload, filename) in enumerate(images, 1):
            digest = hashlib.sha1(payload).hexdigest()
            if digest in known_hashes:
                skipped_dup += 1
                continue
            try:
                image = Image.open(io.BytesIO(payload))
                image.load()
            except Exception:
                failed += 1
                continue
            src, raw = encode_jpeg(image)
            if not src:
                failed += 1
                continue
            digest = hashlib.sha1(raw).hexdigest()
            if digest in known_hashes:
                skipped_dup += 1
                continue
            records.append({
                "id": "sub-" + digest[:16],
                "name": clean_name(f"投稿 · {nickname}" + (f" · {label}" if label else "")) or "朋友投稿",
                "src": src,
            })
            known_hashes.add(digest)
            added.append(records[-1]["name"])

        known_messages.add(message_id)

    client.logout()

    # 控制总数（page 侧硬上限 60）
    budget = MAX_TOTAL - base_count
    dropped = 0
    if len(records) > budget:
        dropped = len(records) - budget
        records = records[-budget:]
        log(f"照片超过容量上限（基础 {base_count} 张 + 投稿最多 {budget} 张），丢弃最旧的 {dropped} 张投稿。")

    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    DATA_FILE.write_text(json.dumps(records, ensure_ascii=False, indent=1), encoding="utf-8")

    payload = json.dumps(records, ensure_ascii=False, separators=(",", ":"))
    CONTENT = (
        "/* 朋友投稿的照片。由 GitHub Actions 自动写入，请勿手工编辑。 */\n"
        f"globalThis.TreeSubmittedPhotos = {payload};\n"
        "if (Array.isArray(globalThis.TreeSharedPhotos)) {\n"
        "  globalThis.TreeSharedPhotos = globalThis.TreeSharedPhotos.concat(globalThis.TreeSubmittedPhotos);\n"
        "}\n"
    )
    SUBMISSIONS_JS.write_text(CONTENT, encoding="utf-8")

    STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps({
        "messages": sorted(known_messages)[-2000:],
        "hashes": sorted(known_hashes)[-2000:],
    }, ensure_ascii=False, indent=1), encoding="utf-8")

    log(f"新增 {len(added)} 张，重复跳过 {skipped_dup} 张，失败 {failed} 张，丢弃 {dropped} 张。")
    log(f"投稿总数 {len(records)} 张（页面总上限 {MAX_TOTAL}，基础 {base_count} 张）。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
