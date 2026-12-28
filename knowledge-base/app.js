const STORAGE_KEY = "zhijian-knowledge-base-v1";

const starterArticles = [
  {
    id: "welcome",
    title: "把零散想法，整理成可复用的知识",
    category: "使用指南",
    tags: ["知识管理", "开始使用"],
    summary: "知识库不是囤积资料的仓库，而是让重要信息在需要时找得到、用得上的地方。",
    content: "从一个具体问题开始记录，而不是先搭一套复杂分类。\n\n每条笔记尽量写清楚背景、结论和下一步。以后遇到相似问题时，这些上下文会比单独的一句话更有用。\n\n可以先把灵感、阅读摘录、工作方法分别放进不同分类。分类不必一次定好，随着内容增加再调整就行。",
    updatedAt: "2026-12-28T09:00:00.000Z",
  },
  {
    id: "weekly-review",
    title: "每周回顾：让记录真正变成经验",
    category: "工作方法",
    tags: ["复盘", "习惯"],
    summary: "用一个轻量的周回顾，把散落的记录串成经验，顺手整理下一周的重点。",
    content: "每周留出十分钟，回答三个问题：\n\n1. 这周什么事情进展顺利？\n2. 哪件事让我卡住了，我学到了什么？\n3. 下周最值得优先完成的一件事是什么？\n\n把答案记在这里即可。持续一段时间后，回头查看这些记录，会更容易发现自己的工作规律。",
    updatedAt: "2026-12-25T09:00:00.000Z",
  },
  {
    id: "reading-notes",
    title: "阅读笔记：从摘录走向自己的理解",
    category: "阅读笔记",
    tags: ["阅读", "笔记"],
    summary: "不只保存原文，也补上一句自己的解释、疑问或实际应用场景。",
    content: "记录一段内容时，可以用下面的结构：\n\n核心观点：作者最想表达什么？\n我的理解：这和我已有的经验有什么联系？\n可以应用：我准备把它用在哪个具体场景？\n\n如果暂时没有想法，先记下来源和关键词，之后再回来补充也可以。",
    updatedAt: "2026-12-20T09:00:00.000Z",
  },
  {
    id: "capture-ideas",
    title: "灵感收集：先捕捉，再整理",
    category: "灵感",
    tags: ["灵感", "收集"],
    summary: "灵感出现时先快速记下来，避免为了找分类而打断思路。",
    content: "记录灵感时，先写下最原始的一句话，再补充触发它的场景。暂时不确定归属也没关系，可以先放进“灵感”分类。\n\n每隔一段时间浏览一次，把仍然有价值的想法整理成独立条目；过时的内容可以归档或删除。",
    updatedAt: "2026-12-18T09:00:00.000Z",
  },
];

const main = document.querySelector("#main-content");
const categoryList = document.querySelector("#category-list");
const countLabel = document.querySelector("#entry-count");
const locationLabel = document.querySelector("#current-location");
const searchInput = document.querySelector("#search-input");
const toast = document.querySelector("#toast");
const importFile = document.querySelector("#import-file");

let articles = loadArticles();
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

  if (activeView.type === "editor") {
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
      const create = element("button", "primary-button", "写下第一条");
      create.type = "button";
      create.dataset.action = "new";
      empty.append(create);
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

render();
