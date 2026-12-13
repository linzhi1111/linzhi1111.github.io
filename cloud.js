/* 云端照片：通过 CloudBase 云函数收发投稿照片。
 * 安全：这里只放 envId 与 Publishable Key（两者都是公开安全的），
 *       Secret Key / SMTP 授权码等一律只存在云函数的环境变量里，绝不上前端。
 */
import cloudbase from "https://esm.sh/@cloudbase/js-sdk@3.11.3";

const ENV_ID = "pretty-pheasant-d5fzoc8t056a7860";  // 环境 ID
const ACCESS_KEY = "eyJhbGciOiJSUzI1NiIsImtpZCI6ImM5ZjY3M2ZlLWMyYTQtNDRhZi1iZTg0LTUzYjJiZTZjOTA1YiJ9.eyJpc3MiOiJodHRwczovL3ByZXR0eS1waGVhc2FudC1kNWZ6b2M4dDA1NmE3ODYwLmFwLXNoYW5naGFpLnRjYi1hcGkudGVuY2VudGNsb3VkYXBpLmNvbSIsInN1YiI6ImFub24iLCJhdWQiOiJwcmV0dHktcGhlYXNhbnQtZDVmem9jOHQwNTZhNzg2MCIsImV4cCI6NDEwMDgzMDA3NywiaWF0IjoxNzk3MTQ2ODc3LCJub25jZSI6Im9YX1k2WmI2VGllSHEybzhSbDZwRkEiLCJhdF9oYXNoIjoib1hfWTZaYjZUaWVIcTJvOFJsNnBGQSIsIm5hbWUiOiJBbm9ueW1vdXMiLCJzY29wZSI6ImFub255bW91cyIsInByb2plY3RfaWQiOiJwcmV0dHktcGhlYXNhbnQtZDVmem9jOHQwNTZhNzg2MCIsIm1ldGEiOnsicGxhdGZvcm0iOiJQdWJsaXNoYWJsZUtleSJ9LCJyb2xlIjoiYW5vbiIsImlzX2Fub255bW91cyI6dHJ1ZSwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiYW5vbnltb3VzIiwicHJvdmlkZXJzIjpbImFub255bW91cyJdfSwidXNlcl9tZXRhZGF0YSI6eyJuYW1lIjoiQW5vbnltb3VzIn0sInVzZXJfdHlwZSI6IiIsImNsaWVudF90eXBlIjoiY2xpZW50X3VzZXIiLCJpc19zeXN0ZW1fYWRtaW4iOmZhbHNlfQ.81ZmqCKifruF0d5dDHudtrShaVDxICSUrfa61mW9_evpVYxPfPyykEzcSB3Z7nRNNQLFnQ01Rg7aSMzOP4eSQpXSPhKgqeffXJFulhgk6tf-E88vyWFTGsj9QaChvnmQZRqlw9ybJI5XAhWLQUvlr4hdah2bQkmnqZY_WMU74q-uorH4dzRqUsO6w_ZZc-lk4_GdYudhfRU_ZmD8Ikwv9Jt3_pEq3zN0ckmtTRCI8qEicWdq2eexIpeHopRps0HxosKIQ-sXSbthU66Q2OKzSj5e6qDgFt2Q1Kh0jYaQNAkUSYyVmza2et6x8GPsrwJVr2Ni3beS3SNiU-_FrrLb_Q";  // Publishable Key（公开安全）

const CloudPhotos = (() => {
  let app = null;
  let readyPromise = null;

  function ready() {
    if (!readyPromise) {
      readyPromise = (async () => {
        try {
          app = cloudbase.init({ env: ENV_ID, accessKey: ACCESS_KEY });
          // Web 端推荐 Publishable Key 鉴权，无需登录步骤。
        } catch (e) {
          app = null;
          console.error("[cloud] CloudBase 初始化失败：", e && e.message);
        }
      })();
    }
    return readyPromise;
  }

  async function call(action, data) {
    await ready();
    if (!app) throw new Error("云端未连接（请检查网络或配置）");
    const res = await app.callFunction({ name: "treePhotos", data: Object.assign({ action }, data || {}) });
    const result = res && res.result;
    if (result && result.error) throw new Error(result.error);
    return result || {};
  }

  // 拉取投稿照片（since 为毫秒时间戳，只返回之后新增的）
  async function listPhotos(since) {
    const result = await call("list", { since: since || 0 });
    return {
      photos: Array.isArray(result.photos) ? result.photos : [],
      serverTime: typeof result.serverTime === "number" ? result.serverTime : 0
    };
  }

  // 提交投稿照片：photos = [{ image: "data:image/jpeg;base64,...", nickname, message }]
  async function submitPhotos(photos) {
    return await call("submit", { photos });
  }

  return { ready, listPhotos, submitPhotos };
})();

globalThis.CloudPhotos = CloudPhotos;
