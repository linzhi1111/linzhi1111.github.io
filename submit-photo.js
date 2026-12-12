/* 好友投稿：在网页里选照片 → 压缩 → 发到林智的邮箱。全程不依赖任何后端。 */
(function () {
  "use strict";

  // 必须用普通端点：/ajax/ 端点会丢弃图片附件，只有普通端点才把照片附在邮件里。
  var ENDPOINT = "https://formsubmit.co/1799738391@qq.com";
  var MAX_PHOTOS = 6;
  var BATCH_SIZE = 3;
  var MAX_SIDE = 1600;
  var TARGET_BYTES = 380 * 1024;

  var dialog = document.getElementById("submit-photo-dialog");
  var openButton = document.getElementById("submit-photo");
  var closeButton = document.getElementById("close-submit-photo");
  var nameInput = document.getElementById("submit-name");
  var noteInput = document.getElementById("submit-note");
  var chooseButton = document.getElementById("submit-choose");
  var fileInput = document.getElementById("submit-input");
  var previews = document.getElementById("submit-previews");
  var status = document.getElementById("submit-status");
  var sendButton = document.getElementById("submit-send");

  if (!dialog || !openButton) return;

  var items = []; // { id, blob, url, size }
  var busy = false;

  function setStatus(text, kind) {
    if (!status) return;
    status.textContent = text;
    status.dataset.kind = kind || "";
  }

  function formatKb(bytes) {
    return Math.max(1, Math.round(bytes / 1024)) + " KB";
  }

  function refreshButtons() {
    if (!sendButton) return;
    sendButton.disabled = busy || items.length === 0;
  }

  function updateSendState() {
    refreshButtons();
    if (busy) return;
    var total = items.reduce(function (sum, item) { return sum + item.size; }, 0);
    if (items.length === 0) {
      setStatus("还没有选照片");
      return;
    }
    setStatus("已选 " + items.length + " 张 · 共 " + formatKb(total) + "，点下面的按钮寄出");
  }

  function renderPreviews() {
    if (!previews) return;
    previews.innerHTML = "";
    items.forEach(function (item, index) {
      var cell = document.createElement("div");
      cell.className = "submit-preview";
      var img = document.createElement("img");
      img.src = item.url;
      img.alt = "第" + (index + 1) + "张照片";
      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "submit-preview-remove";
      remove.setAttribute("aria-label", "移除第" + (index + 1) + "张照片");
      remove.textContent = "×";
      remove.addEventListener("click", function () {
        URL.revokeObjectURL(item.url);
        items.splice(items.indexOf(item), 1);
        renderPreviews();
        updateSendState();
      });
      cell.appendChild(img);
      cell.appendChild(remove);
      previews.appendChild(cell);
    });
  }

  function compress(file) {
    return new Promise(function (resolve, reject) {
      var objectUrl = URL.createObjectURL(file);
      var image = new Image();
      image.onload = function () {
        var width = image.naturalWidth;
        var height = image.naturalHeight;
        var scale = Math.min(1, MAX_SIDE / Math.max(width, height));
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
        var canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        var context = canvas.getContext("2d");
        context.fillStyle = "#000";
        context.fillRect(0, 0, width, height);
        context.drawImage(image, 0, 0, width, height);
        URL.revokeObjectURL(objectUrl);

        function attempt(quality) {
          canvas.toBlob(function (blob) {
            if (!blob) {
              reject(new Error("这张照片没法压缩，换一张试试"));
              return;
            }
            if (blob.size > TARGET_BYTES && quality > 0.52) {
              attempt(quality - 0.12);
              return;
            }
            resolve(blob);
          }, "image/jpeg", quality);
        }
        attempt(0.86);
      };
      image.onerror = function () {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("这张照片打不开（可能是 HEIC 格式），换一张试试"));
      };
      image.src = objectUrl;
    });
  }

  function addFiles(fileList) {
    var photos = [];
    for (var i = 0; i < fileList.length; i += 1) {
      if (fileList[i] && /^image\//.test(fileList[i].type || "")) photos.push(fileList[i]);
    }
    if (photos.length === 0) {
      setStatus("请选择图片文件（JPG / PNG / WebP）", "warn");
      return;
    }
    var room = MAX_PHOTOS - items.length;
    var skipped = 0;
    if (photos.length > room) {
      skipped = photos.length - room;
      photos = photos.slice(0, room);
    }
    setStatus("正在压缩 " + photos.length + " 张照片…");
    var chain = Promise.resolve();
    photos.forEach(function (file) {
      chain = chain.then(function () {
        return compress(file).then(function (blob) {
          items.push({ blob: blob, url: URL.createObjectURL(blob), size: blob.size });
          renderPreviews();
        }).catch(function (error) {
          setStatus(error.message, "warn");
        });
      });
    });
    chain.then(function () {
      updateSendState();
      if (skipped > 0) setStatus("一次最多 " + MAX_PHOTOS + " 张，已忽略多出的 " + skipped + " 张", "warn");
    });
  }

  function postBatch(batch, meta, batchIndex, batchTotal) {
    var form = new FormData();
    var subjectName = meta.name ? meta.name : "匿名朋友";
    form.append("_subject", "圣诞树投稿 · " + subjectName + (batchTotal > 1 ? " · 第" + batchIndex + "批" : ""));
    form.append("_template", "table");
    form.append("_captcha", "false");
    form.append("投稿人", subjectName);
    if (meta.note) form.append("想说的话", meta.note);
    form.append("照片张数", String(batch.length));
    form.append("投稿时间", new Date().toLocaleString("zh-CN"));
    batch.forEach(function (item, index) {
      form.append("photo" + (index + 1), item.blob, "photo-" + (index + 1) + ".jpg");
    });
    return fetch(ENDPOINT, {
      method: "POST",
      headers: { Accept: "text/html,application/json" },
      body: form
    }).then(function (response) {
      return response.text().then(function (text) {
        if (!response.ok) throw new Error("邮箱通道拒绝了这次投稿（" + response.status + "）");
        if (/needs Activation/i.test(text)) {
          throw new Error("This form needs Activation（投稿通道未激活）");
        }
        // 普通端点返回 HTML 感谢页（含 "submitted successfully"），ajax 端点返回 JSON。
        if (/submitted successfully/i.test(text)) return true;
        var data = null;
        try { data = JSON.parse(text); } catch (error) { data = null; }
        if (data && String(data.success) === "true") return true;
        throw new Error("邮箱通道没有确认收到");
      });
    });
  }

  function send() {
    if (busy || items.length === 0) return;
    var meta = {
      name: (nameInput && nameInput.value.trim().slice(0, 20)) || "",
      note: (noteInput && noteInput.value.trim().slice(0, 60)) || ""
    };
    var batches = [];
    for (var i = 0; i < items.length; i += BATCH_SIZE) batches.push(items.slice(i, i + BATCH_SIZE));

    busy = true;
    sendButton.disabled = true;
    chooseButton.disabled = true;

    var sent = 0;
    var chain = Promise.resolve();
    batches.forEach(function (batch, index) {
      chain = chain
        .then(function () {
          setStatus("正在寄出 " + (index + 1) + "/" + batches.length + " 批…");
          return postBatch(batch, meta, index + 1, batches.length);
        })
        .then(function () { sent += batch.length; });
    });

    chain.then(function () {
      items.forEach(function (item) { URL.revokeObjectURL(item.url); });
      items = [];
      renderPreviews();
      if (nameInput) nameInput.value = "";
      if (noteInput) noteInput.value = "";
      setStatus("已寄出 " + sent + " 张 ✧ 林智会收到邮件，挑中的照片就挂到树上。", "ok");
    }).catch(function (error) {
      var reason = error && error.message ? error.message : "";
      if (/activation/i.test(reason)) {
        setStatus("这个地址的投稿通道还没激活（本地预览会这样）。请直接在正式网址里投稿。", "warn");
      } else {
        setStatus("发送失败：" + (reason || "网络不稳定") + "。请再点一次「寄出照片」。", "warn");
      }
    }).then(function () {
      busy = false;
      chooseButton.disabled = false;
      refreshButtons();
    });
  }

  openButton.addEventListener("click", function () {
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    updateSendState();
  });

  if (closeButton) closeButton.addEventListener("click", function () { dialog.close(); });
  dialog.addEventListener("click", function (event) { if (event.target === dialog) dialog.close(); });

  chooseButton.addEventListener("click", function () { fileInput.click(); });
  fileInput.addEventListener("change", function () {
    addFiles(fileInput.files || []);
    fileInput.value = "";
  });
  sendButton.addEventListener("click", send);

  updateSendState();
})();
