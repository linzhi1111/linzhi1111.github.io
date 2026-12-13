/* 好友投稿：在网页里选照片 → 压缩 → 经云函数上传到云存储并入库（校验在云端）。 */
(function () {
  "use strict";

  var MAX_PHOTOS = 6;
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

  function blobToDataURI(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error("照片读取失败，换一张试试")); };
      reader.readAsDataURL(blob);
    });
  }

  async function send() {
    if (busy || items.length === 0) return;
    var nickname = (nameInput && nameInput.value.trim().slice(0, 20)) || "";
    var message = (noteInput && noteInput.value.trim().slice(0, 60)) || "";

    busy = true;
    sendButton.disabled = true;
    chooseButton.disabled = true;

    try {
      var cloud = globalThis.CloudPhotos;
      if (!cloud) throw new Error("云端投稿还没准备好，请稍后再试");
      var photos = [];
      for (var i = 0; i < items.length; i += 1) {
        setStatus("正在准备第 " + (i + 1) + " / " + items.length + " 张…");
        photos.push({ image: await blobToDataURI(items[i].blob), nickname: nickname, message: message });
      }
      setStatus("正在上传 " + photos.length + " 张…");
      var result = await cloud.submitPhotos(photos);
      var accepted = (result && typeof result.accepted === "number") ? result.accepted : photos.length;

      items.forEach(function (item) { URL.revokeObjectURL(item.url); });
      items = [];
      renderPreviews();
      if (nameInput) nameInput.value = "";
      if (noteInput) noteInput.value = "";
      setStatus("已寄出 " + accepted + " 张 ✧ 照片收到啦，挑中的会挂到树上。", "ok");
    } catch (error) {
      var reason = error && error.message ? error.message : "";
      setStatus("发送失败：" + (reason || "网络不稳定") + "。请再点一次「寄出照片」。", "warn");
    } finally {
      busy = false;
      chooseButton.disabled = false;
      refreshButtons();
    }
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
