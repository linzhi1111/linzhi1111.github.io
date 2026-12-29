const STORAGE_KEY = "zhijian-knowledge-base-v1";
const AI_CONFIG_KEY = "zhijian-ai-config-v1";

const starterArticles = [];

const main = document.querySelector("#main-content");
const categoryList = document.querySelector("#category-list");
const countLabel = document.querySelector("#entry-count");
const locationLabel = document.querySelector("#current-location");
const searchInput = document.querySelector("#search-input");
const toast = document.querySelector("#toast");
const importFile = document.querySelector("#import-file");
const importDocInput = document.querySelector("#import-doc-input");

let articles = loadArticles();
let aiConfig = loadAiConfig();
let aiModels = [];
let aiHistory = [];
let activeView = { type: "home", category: "" };
let searchTerm = "";
let toastTimer;

function loadArticles() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [...starterArticles];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed) || !parsed.every(isArticle)) throw new Error("备份内容格式不正确。");
    return parsed;
  } catch (error) {
    window.setTimeout(() => showToast(`无法读取本地知识库：${error.message}`, true), 0);
    return [...starterArticles];
  }
}

function isArticle(item) {
  return item && typeof item.id === "string" && typeof item.title === "string"
    && typeof item.category === "string" && typeof item.content === "string"
    && Array.isArray(item.tags) && item.tags.every((tag) => typeof tag === "string");
}

function saveArticles() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(articles));
    return true;
  } catch (error) {
    showToast(`保存失败：${error.message}`, true);
    return false;
  }
}

function loadAiConfig() {
  try {
    const stored = localStorage.getItem(AI_CONFIG_KEY);
    if (!stored) return { baseUrl: "", apiKey: "", model: "" };
    const parsed = JSON.parse(stored);
    return {
      baseUrl: typeof parsed.baseUrl === "string" ? parsed.baseUrl : "",
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
      model: typeof parsed.model === "string" ? parsed.model : "",
    };
  } catch {
    return { baseUrl: "", apiKey: "", model: "" };
  }
}

function saveAiConfig(config) {
  try {
    localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(config));
    aiConfig = config;
    return true;
  } catch (error) {
    showToast(`保存 AI 配置失败：${error.message}`, true);
    return false;
  }
}

function normalizeBaseUrl(url) {
  return url
    .trim()
    .replace(/\/+$/, "")
    .replace(/\/(?:chat\/completions|models)$/i, "");
}

function getBaseUrlCandidates(url) {
  const base = normalizeBaseUrl(url);
  if (!base) return [];
  // 已经是版本路径（/v1、/v2 等）就直接用；否则优先补 /v1，再退回原路径。
  if (/\/v\d+$/i.test(base)) return [base];
  return [`${base}/v1`, base];
}

async function fetchWithBaseFallback(baseUrl, endpoint, options) {
  const candidates = getBaseUrlCandidates(baseUrl);
  if (!candidates.length) throw new Error("请先填写 Base URL");
  let lastError;
  for (const base of candidates) {
    let res;
    try {
      res = await fetch(`${base}${endpoint}`, options);
    } catch (error) {
      throw new Error(`无法连接服务（${error.message}）。请检查地址，以及该服务是否允许浏览器跨域访问。`);
    }
    // 只有 404/405 才换路径；401/403 等说明接口已找到，直接交给上层展示鉴权错误。
    if (res.status === 404 || res.status === 405) {
      lastError = new Error(`HTTP ${res.status}`);
      continue;
    }
    return { res, baseUrl: base };
  }
  throw new Error(`未找到接口（${lastError?.message || "路径不匹配"}），请检查 Base URL`);
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "日期未知";
  return new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "short", day: "numeric" }).format(date);
}

function showToast(message, isError = false) {
  window.clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.toggle("is-error", isError);
  toast.classList.add("is-visible");
  toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 3200);
}

function navigate(view) {
  activeView = view;
  render();
  main.focus({ preventScroll: true });
}

function render() {
  countLabel.textContent = String(articles.length);
  renderCategories();

  if (activeView.type === "ai") {
    locationLabel.textContent = "AI 问答";
    renderAi();
  } else if (activeView.type === "editor") {
    locationLabel.textContent = activeView.articleId ? "编辑条目" : "新建条目";
    renderEditor(activeView.articleId);
  } else if (activeView.type === "article") {
    const article = articles.find((item) => item.id === activeView.articleId);
    if (article) {
      locationLabel.textContent = article.category;
      renderArticle(article);
    } else {
      activeView = { type: "home", category: "" };
      renderHome();
    }
  } else {
    locationLabel.textContent = searchTerm ? "搜索结果" : activeView.category || "知识总览";
    renderHome();
  }
}

function renderCategories() {
  const categoryCounts = new Map();
  for (const article of articles) categoryCounts.set(article.category, (categoryCounts.get(article.category) || 0) + 1);
  categoryList.replaceChildren();

  for (const [category, count] of [...categoryCounts.entries()].sort(([a], [b]) => a.localeCompare(b, "zh-CN"))) {
    const button = element("button", `category-link${activeView.category === category && activeView.type === "home" ? " is-active" : ""}`);
    button.type = "button";
    button.dataset.action = "category";
    button.dataset.category = category;
    button.append(element("span", "category-mark"), element("span", "", category), element("span", "category-count", String(count)));
    categoryList.append(button);
  }
}

function getVisibleArticles() {
  const query = searchTerm.trim().toLocaleLowerCase();
  return articles
    .filter((article) => !activeView.category || article.category === activeView.category)
    .filter((article) => {
      if (!query) return true;
      return [article.title, article.summary || "", article.content, article.category, ...article.tags]
        .join(" ").toLocaleLowerCase().includes(query);
    })
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

function renderHome() {
  main.replaceChildren();
  const visible = getVisibleArticles();
  const filtered = Boolean(searchTerm || activeView.category);

  if (!filtered) {
    const hero = element("section", "hero");
    hero.append(
      element("div", "eyebrow", "A SPACE FOR YOUR IDEAS"),
      element("h1", "", "给知识一个安放的地方"),
      element("p", "", "收集灵感、整理经验、连接想法。这里是你的个人知识花园，从一条笔记开始。"),
    );
    const meta = element("div", "hero-meta");
    const total = element("span");
    total.append(element("strong", "", String(articles.length)), document.createTextNode(" 条知识记录"));
    const cats = new Set(articles.map((article) => article.category)).size;
    const categoryMeta = element("span");
    categoryMeta.append(element("strong", "", String(cats)), document.createTextNode(" 个分类"));
    meta.append(total, categoryMeta);
    hero.append(meta);
    main.append(hero);
  }

  const heading = element("div", "section-heading");
  const headingText = element("div");
  const headingTitle = searchTerm ? "搜索结果" : activeView.category || (filtered ? "条目" : "最近记录");
  headingText.append(element("h2", "", headingTitle), element("p", "", `${visible.length} 条内容`));
  const addButton = element("button", "section-action", "＋ 新建条目");
  addButton.type = "button";
  addButton.dataset.action = "new";
  heading.append(headingText, addButton);
  main.append(heading);

  if (!visible.length) {
    const empty = element("section", "empty-state");
    empty.append(
      element("div", "empty-icon", searchTerm ? "⌕" : "＋"),
      element("h2", "", searchTerm ? "没有找到匹配内容" : "这里还没有条目"),
      element("p", "", searchTerm ? "试试其他关键词，或清空搜索重新浏览。" : "先记下一个想法、经验或有用的信息，让知识库从这里开始。"),
    );
    if (!searchTerm) {
      const actions = element("div", "empty-actions");
      const create = element("button", "primary-button", "写下第一条");
      create.type = "button";
      create.dataset.action = "new";
      const importDoc = element("button", "secondary-button", "导入文件");
      importDoc.type = "button";
      importDoc.dataset.action = "import-doc";
      actions.append(create, importDoc);
      empty.append(actions);
    }
    main.append(empty);
    return;
  }

  const grid = element("div", "article-grid");
  for (const article of visible) grid.append(createArticleCard(article));
  main.append(grid);
}

function createArticleCard(article) {
  const card = element("button", "article-card");
  card.type = "button";
  card.dataset.action = "open";
  card.dataset.id = article.id;

  const top = element("div", "article-card-top");
  top.append(element("span", "category-pill", article.category), element("span", "article-date", formatDate(article.updatedAt)));
  card.append(top, element("h3", "", article.title), element("p", "", article.summary || article.content.slice(0, 120)));
  const tags = element("div", "tag-row");
  for (const tag of article.tags.slice(0, 4)) tags.append(element("span", "tag", tag));
  card.append(tags);
  return card;
}

function renderArticle(article) {
  main.replaceChildren();
  const page = element("article", "article-page");
  const back = element("button", "back-link", "← 返回知识总览");
  back.type = "button";
  back.dataset.action = "home";

  const header = element("header", "article-header");
  header.append(element("span", "category-pill", article.category), element("h1", "", article.title));
  const info = element("div", "article-info");
  info.append(element("span", "", `更新于 ${formatDate(article.updatedAt)}`), element("span", "", `${article.content.replace(/\s/g, "").length} 个字`));
  header.append(info);
  const actions = element("div", "article-actions");
  const edit = element("button", "small-button", "编辑");
  edit.type = "button";
  edit.dataset.action = "edit";
  edit.dataset.id = article.id;
  const remove = element("button", "small-button danger", "删除");
  remove.type = "button";
  remove.dataset.action = "delete";
  remove.dataset.id = article.id;
  actions.append(edit, remove);
  header.append(actions);

  const body = element("div", "article-body");
  const paragraphs = article.content.split(/\n\s*\n/).filter((paragraph) => paragraph.trim());
  for (const paragraph of paragraphs) body.append(element("p", "", paragraph));
  const tags = element("div", "article-tags");
  for (const tag of article.tags) tags.append(element("span", "tag", tag));
  page.append(back, header, body, tags);
  main.append(page);
}

function renderEditor(articleId) {
  main.replaceChildren();
  const article = articles.find((item) => item.id === articleId);
  const editor = element("section", "editor");
  const back = element("button", "back-link", "← 返回");
  back.type = "button";
  back.dataset.action = article ? "open" : "home";
  if (article) back.dataset.id = article.id;

  const form = element("form", "");
  const title = element("h1", "", article ? "编辑知识条目" : "写下新知识");
  const intro = element("p", "editor-intro", "把有用的信息记录下来，之后更容易找到、复用。");
  const titleField = createField("标题", "title", "text", article?.title || "", "给这条知识一个清晰的标题");
  titleField.input.required = true;
  titleField.input.maxLength = 120;
  const categoryField = createField("分类", "category", "text", article?.category || "", "例如：灵感、工作方法、阅读笔记");
  categoryField.input.required = true;
  categoryField.input.maxLength = 40;
  const tagsField = createField("标签", "tags", "text", article?.tags.join(", ") || "", "用逗号分隔多个标签");
  const contentField = createField("正文", "content", "textarea", article?.content || "", "写下背景、结论、步骤或自己的理解…");
  contentField.input.required = true;
  const help = element("span", "form-help", "纯文本内容，段落之间空一行。");
  contentField.field.append(help);

  const actions = element("div", "form-actions");
  const submit = element("button", "primary-button", "保存条目");
  submit.type = "submit";
  const cancel = element("button", "secondary-button", "取消");
  cancel.type = "button";
  cancel.dataset.action = article ? "open" : "home";
  if (article) cancel.dataset.id = article.id;
  actions.append(submit, cancel);
  form.append(title, intro, titleField.field, categoryField.field, tagsField.field, contentField.field, actions);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const now = new Date().toISOString();
    const updated = {
      id: article?.id || createId(),
      title: titleField.input.value.trim(),
      category: categoryField.input.value.trim(),
      tags: tagsField.input.value.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean),
      content: contentField.input.value.trim(),
      summary: article?.summary || contentField.input.value.trim().replace(/\s+/g, " ").slice(0, 120),
      updatedAt: now,
    };
    if (!updated.title || !updated.category || !updated.content) return;
    const previous = articles;
    if (article) articles = articles.map((item) => item.id === article.id ? updated : item);
    else articles = [updated, ...articles];
    if (saveArticles()) {
      showToast(article ? "条目已更新" : "新条目已保存");
      navigate({ type: "article", articleId: updated.id });
    } else {
      articles = previous;
      render();
    }
  });

  editor.append(back, form);
  main.append(editor);
  titleField.input.focus({ preventScroll: true });
}

function createField(label, name, type, value, placeholder) {
  const field = element("div", "form-field");
  const labelNode = element("label", "", label);
  labelNode.htmlFor = `field-${name}`;
  const input = type === "textarea" ? document.createElement("textarea") : document.createElement("input");
  input.id = `field-${name}`;
  input.name = name;
  input.value = value;
  input.placeholder = placeholder;
  if (type !== "textarea") input.type = type;
  field.append(labelNode, input);
  return { field, input };
}

function createId() {
  return globalThis.crypto?.randomUUID?.() || `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function exportArticles() {
  const content = new Blob([JSON.stringify(articles, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(content);
  const link = document.createElement("a");
  link.href = url;
  link.download = "zhijian-knowledge-base.json";
  link.click();
  URL.revokeObjectURL(url);
  showToast("知识库备份已导出");
}

async function importArticles(file) {
  try {
    const imported = JSON.parse(await file.text());
    if (!Array.isArray(imported) || !imported.every(isArticle)) {
      throw new Error("文件内容不符合知识库备份格式。");
    }
    if (!window.confirm(`导入将替换当前 ${articles.length} 条内容，确定继续吗？`)) return;
    const previous = articles;
    articles = imported.map((article) => ({
      ...article,
      tags: [...article.tags],
      summary: typeof article.summary === "string" ? article.summary : article.content.slice(0, 120),
      updatedAt: typeof article.updatedAt === "string" ? article.updatedAt : new Date().toISOString(),
    }));
    if (!saveArticles()) {
      articles = previous;
      render();
      return;
    }
    navigate({ type: "home", category: "" });
    showToast(`已导入 ${articles.length} 条内容`);
  } catch (error) {
    showToast(`导入失败：${error.message}`, true);
  } finally {
    importFile.value = "";
  }
}

async function importDocFiles(fileList) {
  const files = [...fileList];
  if (!files.length) return;
  const now = new Date().toISOString();
  const added = [];
  for (const file of files) {
    try {
      const content = (await file.text()).trim();
      if (!content) continue;
      const title = file.name.replace(/\.[^.]+$/, "").trim() || "未命名文件";
      added.push({
        id: createId(),
        title,
        category: "未分类",
        tags: [],
        summary: content.replace(/\s+/g, " ").slice(0, 120),
        content,
        updatedAt: now,
      });
    } catch (error) {
      showToast(`读取“${file.name}”失败：${error.message}`, true);
    }
  }
  if (!added.length) {
    showToast("没有可导入的文本内容", true);
    return;
  }
  const previous = articles;
  articles = [...added, ...articles];
  if (saveArticles()) {
    navigate({ type: "home", category: "" });
    showToast(`已导入 ${added.length} 个文件，可在条目里编辑分类`);
  } else {
    articles = previous;
    render();
  }
}

function buildKnowledgeContext(question) {
  const tokenize = (text) => {
    const tokens = [];
    for (const seg of text.toLocaleLowerCase().split(/[\s,，。！？?、;；:：/\\()（）"'“”‘’]+/).filter(Boolean)) {
      if (/[\u4e00-\u9fa5]/.test(seg)) {
        const clean = seg.replace(/[^\u4e00-\u9fa5a-z0-9]/g, "");
        if (clean.length <= 4) tokens.push(clean);
        else for (let i = 0; i < clean.length - 1; i++) tokens.push(clean.slice(i, i + 2));
      } else if (seg.length >= 2) {
        tokens.push(seg);
      }
    }
    return tokens;
  };
  const queryTokens = [...new Set(tokenize(question))];
  const score = (article) => {
    const hay = [article.title, article.category, article.summary || "", article.content, ...article.tags].join(" ").toLocaleLowerCase();
    let hits = 0;
    for (const token of queryTokens) if (hay.includes(token)) hits += 1;
    return hits;
  };
  const ranked = [...articles].sort((a, b) => score(b) - score(a) || new Date(b.updatedAt) - new Date(a.updatedAt));
  const budget = 24000;
  const parts = [];
  let used = 0;
  for (const article of ranked) {
    const block = `【${article.title}】\n分类：${article.category}\n${article.content}`;
    if (used + block.length > budget && parts.length) break;
    parts.push(block);
    used += block.length;
  }
  return parts.join("\n\n---\n\n");
}

async function fetchAiModels() {
  const baseUrl = normalizeBaseUrl(aiConfig.baseUrl);
  const apiKey = aiConfig.apiKey.trim();
  if (!baseUrl || !apiKey) {
    showToast("请先填写 Base URL 和 API Key", true);
    return;
  }
  const button = document.querySelector("#ai-fetch-models");
  if (button) { button.disabled = true; button.textContent = "拉取中…"; }
  try {
    const { res, baseUrl: resolvedBase } = await fetchWithBaseFallback(aiConfig.baseUrl, "/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const err = await res.json();
        if (err?.error?.message) detail = err.error.message;
        else if (err?.message) detail = err.message;
      } catch {}
      throw new Error(detail);
    }
    const data = await res.json();
    const rawList = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
    aiModels = rawList.map((item) => item.id).filter((id) => typeof id === "string").sort((a, b) => a.localeCompare(b));
    if (!aiModels.length) throw new Error("服务未返回模型列表");
    const list = document.querySelector("#ai-model-options");
    if (list) {
      list.replaceChildren();
      for (const id of aiModels) {
        const opt = document.createElement("option");
        opt.value = id;
        list.append(opt);
      }
    }
    const modelInput = document.querySelector("#field-ai-model");
    if (modelInput && !modelInput.value.trim() && aiModels.length) {
      modelInput.value = aiConfig.model && aiModels.includes(aiConfig.model) ? aiConfig.model : aiModels[0];
    }
    if (resolvedBase !== baseUrl) {
      aiConfig.baseUrl = resolvedBase;
      const baseInput = document.querySelector("#field-ai-base");
      if (baseInput) baseInput.value = resolvedBase;
      showToast(`已拉取 ${aiModels.length} 个模型，Base URL 已自动适配`);
    } else {
      showToast(`已拉取 ${aiModels.length} 个模型`);
    }
  } catch (error) {
    showToast(`拉取模型失败：${error.message}`, true);
  } finally {
    if (button) { button.disabled = false; button.textContent = "拉取模型"; }
  }
}

async function askAi(question) {
  aiHistory.push({ role: "user", text: question });
  aiHistory.push({ role: "assistant", text: "思考中…", pending: true });
  renderAiChat();

  const noMatch = "没有找到对应记录";
  if (!articles.length) {
    aiHistory[aiHistory.length - 1] = { role: "assistant", text: noMatch };
    renderAiChat();
    return;
  }

  const cfg = aiConfig;
  if (!cfg.baseUrl.trim() || !cfg.apiKey.trim() || !cfg.model.trim()) {
    aiHistory[aiHistory.length - 1] = { role: "assistant", text: "请先在上方填写并保存 Base URL、API Key 和模型。", isError: true };
    renderAiChat();
    return;
  }

  const context = buildKnowledgeContext(question);
  const systemPrompt = "你是个人知识库的问答助手。只能依据下面【知识库内容】回答用户的问题，禁止编造、禁止使用知识库以外的信息。用通俗易懂的大白话回答，尽量简洁清楚。如果【知识库内容】里没有能回答该问题的对应内容，就只回复这一句话：没有找到对应记录。不要补充任何解释或其它文字。";
  try {
    const { res, baseUrl: resolvedBase } = await fetchWithBaseFallback(cfg.baseUrl, "/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: cfg.model.trim(),
        temperature: 0.2,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `【知识库内容】\n${context}\n\n【我的问题】\n${question}` },
        ],
      }),
    });
    if (resolvedBase !== normalizeBaseUrl(cfg.baseUrl)) {
      aiConfig.baseUrl = resolvedBase;
      const baseInput = document.querySelector("#field-ai-base");
      if (baseInput) baseInput.value = resolvedBase;
    }
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const err = await res.json();
        if (err?.error?.message) detail = err.error.message;
      } catch {}
      throw new Error(detail);
    }
    const data = await res.json();
    const answer = data?.choices?.[0]?.message?.content?.trim();
    aiHistory[aiHistory.length - 1] = { role: "assistant", text: answer || noMatch };
  } catch (error) {
    aiHistory[aiHistory.length - 1] = { role: "assistant", text: `请求失败：${error.message}`, isError: true };
  }
  renderAiChat();
}

function renderAiChat() {
  const chat = document.querySelector("#ai-chat");
  if (!chat) return;
  chat.replaceChildren();
  for (const item of aiHistory) {
    const msg = element("div", `ai-msg ${item.role}${item.isError ? " is-error" : ""}`);
    msg.append(element("span", "ai-msg-label", item.role === "user" ? "我" : "AI"));
    msg.append(element("div", "ai-msg-bubble", item.text));
    chat.append(msg);
  }
  chat.scrollTop = chat.scrollHeight;
}

function renderAi() {
  main.replaceChildren();
  const page = element("section", "ai-page");
  const back = element("button", "back-link", "← 返回知识总览");
  back.type = "button";
  back.dataset.action = "home";

  page.append(
    back,
    element("h1", "", "问知识库"),
    element("p", "ai-intro", "把你导入的文件和笔记当作资料，直接用大白话提问。答案只依据库里的内容；找不到就回复「没有找到对应记录」。"),
  );

  const config = element("section", "ai-config");
  const head = element("div", "ai-config-head");
  head.append(element("strong", "", "模型连接设置"));
  const saved = aiConfig.baseUrl && aiConfig.apiKey && aiConfig.model;
  head.append(element("span", "ai-saved-badge", saved ? "已保存，下次打开自动读取" : "尚未配置"));
  config.append(head);

  const grid = element("div", "ai-config-grid");
  const baseField = createField("Base URL", "ai-base", "text", aiConfig.baseUrl, "例如：https://api.deepseek.com/v1");
  const keyField = createField("API Key", "ai-key", "text", aiConfig.apiKey, "填写服务商提供的 API Key");
  keyField.input.type = "password";
  keyField.input.autocomplete = "off";
  grid.append(baseField.field, keyField.field);
  config.append(grid);

  const row = element("div", "ai-config-row");
  const modelField = createField("模型", "ai-model", "text", aiConfig.model, "点「拉取模型」选择，或手动填写模型名");
  const modelDatalist = document.createElement("datalist");
  modelDatalist.id = "ai-model-options";
  modelField.input.setAttribute("list", "ai-model-options");
  modelField.field.append(modelDatalist);
  for (const id of aiModels) {
    const opt = document.createElement("option");
    opt.value = id;
    modelDatalist.append(opt);
  }
  const fetchBtn = element("button", "ai-inline-button", "拉取模型");
  fetchBtn.type = "button";
  fetchBtn.id = "ai-fetch-models";
  const saveBtn = element("button", "ai-primary-button", "保存配置");
  saveBtn.type = "button";
  row.append(modelField.field, fetchBtn, saveBtn);
  config.append(row);

  config.append(element("p", "ai-config-note", "密钥只保存在你当前浏览器，不会写入网站代码或上传到别处；换设备或换浏览器需重新填写。"));
  page.append(config);

  const chat = element("div", "ai-chat");
  chat.id = "ai-chat";
  page.append(chat);

  const askForm = element("form", "ai-ask-form");
  const input = document.createElement("textarea");
  input.id = "ai-question";
  input.placeholder = "针对知识库里的内容提个问题，例如：……的核心观点是什么？";
  input.rows = 1;
  const sendBtn = element("button", "ai-primary-button", "提问");
  sendBtn.type = "submit";
  askForm.append(input, sendBtn);
  page.append(askForm);
  page.append(element("p", "ai-hint", "Enter 发送，Shift + Enter 换行。"));

  fetchBtn.addEventListener("click", () => {
    aiConfig = {
      baseUrl: baseField.input.value.trim(),
      apiKey: keyField.input.value.trim(),
      model: modelField.input.value.trim(),
    };
    fetchAiModels();
  });

  saveBtn.addEventListener("click", () => {
    const next = {
      baseUrl: baseField.input.value.trim(),
      apiKey: keyField.input.value.trim(),
      model: modelField.input.value.trim(),
    };
    if (!next.baseUrl || !next.apiKey || !next.model) {
      showToast("Base URL、API Key 和模型都要填写", true);
      return;
    }
    if (saveAiConfig(next)) {
      head.querySelector(".ai-saved-badge").textContent = "已保存，下次打开自动读取";
      showToast("AI 配置已保存");
    }
  });

  askForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    aiConfig = {
      baseUrl: baseField.input.value.trim() || aiConfig.baseUrl,
      apiKey: keyField.input.value.trim() || aiConfig.apiKey,
      model: modelField.input.value.trim() || aiConfig.model,
    };
    input.value = "";
    askAi(q);
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      askForm.requestSubmit();
    }
  });

  main.append(page);
  renderAiChat();
}

document.addEventListener("click", (event) => {
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const { action, category, id } = control.dataset;
  if (action === "home") {
    searchInput.value = "";
    searchTerm = "";
    navigate({ type: "home", category: "" });
  } else if (action === "new") {
    navigate({ type: "editor", articleId: "" });
  } else if (action === "category") {
    searchInput.value = "";
    searchTerm = "";
    navigate({ type: "home", category });
  } else if (action === "open") {
    navigate({ type: "article", articleId: id });
  } else if (action === "edit") {
    navigate({ type: "editor", articleId: id });
  } else if (action === "delete") {
    const article = articles.find((item) => item.id === id);
    if (article && window.confirm(`确定删除“${article.title}”吗？此操作无法撤销。`)) {
      const previous = articles;
      articles = articles.filter((item) => item.id !== id);
      if (saveArticles()) {
        showToast("条目已删除");
        navigate({ type: "home", category: "" });
      } else {
        articles = previous;
        render();
      }
    }
  } else if (action === "export") {
    exportArticles();
  } else if (action === "import-doc") {
    importDocInput.click();
  } else if (action === "ai") {
    navigate({ type: "ai" });
  }
});

searchInput.addEventListener("input", () => {
  searchTerm = searchInput.value;
  activeView = { type: "home", category: "" };
  render();
});

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    searchInput.focus();
  }
  if (event.key === "Escape" && document.activeElement === searchInput) {
    searchInput.value = "";
    searchTerm = "";
    render();
  }
});

importFile.addEventListener("change", (event) => {
  const [file] = event.target.files;
  if (file) importArticles(file);
});

importDocInput.addEventListener("change", (event) => {
  if (event.target.files.length) importDocFiles(event.target.files);
  event.target.value = "";
});

render();
