(() => {
  const types = ["论文阅读", "力扣刷题", "技术学习", "学习记录"];
  const accents = ["card-blue", "card-coral", "card-mint"];
  const posts = [...(window.sitePosts ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  const learningPosts = posts.filter((post) => post.section === "learning");

  function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value) node.textContent = value;
    return node;
  }

  function postUrl(id) {
    return "post.html?id=" + encodeURIComponent(id);
  }

  function parseBody(body) {
    const text = body.replace(/\r\n?/g, "\n");
    const blocks = [];
    const richBlocks = /^```(?<language>[^\n]*)\n(?<code>[\s\S]*?)^[ \t]*```[ \t]*$|^!\[(?<alt>[^\]\n]*)\]\((?<image>images\/posts\/[\w.-]+\.(?:png|jpe?g|gif|webp|avif))\)[ \t]*$/gim;
    let cursor = 0;

    function addProse(segment) {
      for (const paragraph of segment.trim().split(/\n[ \t]*\n+/)) {
        if (paragraph) blocks.push({ text: paragraph });
      }
    }

    for (const match of text.matchAll(richBlocks)) {
      addProse(text.slice(cursor, match.index));
      blocks.push(match.groups);
      cursor = match.index + match[0].length;
    }
    addProse(text.slice(cursor));
    return blocks;
  }

  function appendLabel(container, post) {
    const isMurmur = post.section === "murmur";
    const label = isMurmur ? post.mood : post.type;
    if (label) container.append(element("span", isMurmur ? "mood" : "tag", label));
  }

  function renderParagraph(text) {
    const paragraph = element("p");
    const links = /(?<![!\\])\[((?:\\[^\r\n]|[^\[\]\\\r\n])+)\]\((?:<([^<>\s]+)>|((?:[^\s()<>]|\([^\s()<>]*\))+))\)/g;
    let cursor = 0;

    for (const match of text.matchAll(links)) {
      let address;
      try {
        address = new URL(match[2] ?? match[3]);
      } catch {
        continue;
      }
      if (!["http:", "https:"].includes(address.protocol) || address.username || address.password) continue;

      const label = match[1].replace(/\\([\[\]\\])/g, "$1");
      const link = element("a", "", label);
      link.href = address.href;
      paragraph.append(text.slice(cursor, match.index), link);
      cursor = match.index + match[0].length;
    }
    paragraph.append(text.slice(cursor));
    return paragraph;
  }

  function renderBody(body) {
    const content = element("div", "learning-body");
    for (const block of parseBody(body)) {
      if (block.code !== undefined) {
        const figure = element("figure", "learning-code");
        const caption = element("figcaption", "", block.language.trim() || "代码");
        const pre = element("pre");
        pre.tabIndex = 0;
        pre.setAttribute("aria-label", caption.textContent);
        pre.append(element("code", "", block.code.replace(/\n$/, "")));
        figure.append(caption, pre);
        content.append(figure);
      } else if (block.image) {
        const figure = element("figure", "learning-image");
        const image = element("img");
        image.alt = block.alt;
        image.src = block.image;
        figure.append(image);
        content.append(figure);
      } else {
        content.append(renderParagraph(block.text));
      }
    }
    return content;
  }

  function renderRecent(container) {
    if (!posts.length) {
      container.append(element("p", "card learning-empty", "还没有帖子。"));
      return;
    }
    for (const [index, post] of posts.slice(0, 3).entries()) {
      const card = element("a", "card recent-post " + accents[index]);
      card.href = postUrl(post.id);
      const meta = element("div", "meta");
      const date = element("time", "date", post.date.slice(5));
      date.dateTime = post.date;
      const label = post.section === "murmur" ? "碎碎念" : post.type;
      meta.append(element("span", "tag", label), date);
      card.append(meta, element("h3", "", post.title), element("p", "post-summary", post.summary));
      container.append(card);
    }
  }

  function renderPostLink(post) {
    const article = element("article", "tl-item");
    article.id = post.id;
    const [, month, day] = post.date.split("-");
    const date = element("time", "tl-badge");
    date.dateTime = post.date;
    date.setAttribute("aria-label", post.date);
    date.append(element("span", "d", String(Number(day))), element("span", "m", Number(month) + "月"));

    const link = element("a", "tl-card learning-summary");
    link.href = postUrl(post.id);
    const heading = element("div");
    appendLabel(heading, post);
    heading.append(element("h3", "", post.title), element("p", "desc post-summary", post.summary));
    link.append(heading, element("span", "learning-chevron"));
    article.append(date, link);
    return article;
  }

  function renderTimeline(container, visible, unit, emptyMessage) {
    container.replaceChildren();
    if (!visible.length) {
      container.append(element("p", "card learning-empty", emptyMessage));
      return;
    }

    const years = new Map();
    for (const post of visible) {
      const year = post.date.slice(0, 4);
      if (!years.has(year)) years.set(year, []);
      years.get(year).push(post);
    }
    for (const [year, entries] of years) {
      const section = element("section", "timeline-year");
      const heading = element("h2", "year-head");
      heading.append(element("span", "year", year), element("span", "year-count", entries.length + " " + unit));
      const timeline = element("div", "timeline");
      timeline.append(...entries.map(renderPostLink));
      section.append(heading, timeline);
      container.append(section);
    }
  }

  function renderFeed(container) {
    const filters = document.getElementById("learning-filters");
    const count = document.getElementById("learning-count");
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    let type = "全部";
    let filterAnimation;

    for (const label of [type, ...types]) {
      const button = element("button", "learning-filter", label);
      button.type = "button";
      button.setAttribute("aria-pressed", String(label === type));
      button.addEventListener("click", () => {
        if (type === label) return;
        type = label;
        showPosts();
        filterAnimation?.cancel();
        if (motion.matches) {
          filterAnimation = container.animate(
            [{ opacity: 0.65, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }],
            { duration: 180, easing: "ease-out" }
          );
        }
      });
      filters.append(button);
    }

    function showPosts() {
      for (const button of filters.children) {
        button.setAttribute("aria-pressed", String(button.textContent === type));
      }
      const visible = type === "全部" ? learningPosts : learningPosts.filter((post) => post.type === type);
      count.textContent = visible.length + " 篇";
      renderTimeline(container, visible, "篇", "这个分类还没有帖子。");
    }

    function redirectLinkedPost() {
      const id = location.hash.slice(1);
      if (learningPosts.some((post) => post.id === id)) location.replace(postUrl(id));
    }

    showPosts();
    redirectLinkedPost();
    window.addEventListener("hashchange", redirectLinkedPost);
  }

  function renderDetail(container) {
    const id = container.dataset.postId ?? new URLSearchParams(location.search).get("id");
    const post = posts.find((entry) => entry.id === id);
    if (!post) {
      container.append(element("h1", "post-missing", "找不到这篇帖子"));
      return;
    }

    document.title = post.title + " · 单位圆的世界";
    if (post.section === "murmur") {
      const back = document.querySelector(".post-back");
      back.href = "murmur.html";
      back.textContent = "← 返回碎碎念";
      document.querySelector(".nav-links .active")?.classList.remove("active");
      document.querySelector('.nav-links a[href="murmur.html"]')?.classList.add("active");
    }
    const article = element("article", "learning-detail");
    const header = element("header", "learning-detail-header");
    const meta = element("div", "learning-detail-meta");
    const date = element("time", "", post.date);
    date.dateTime = post.date;
    appendLabel(meta, post);
    meta.append(date);
    header.append(meta, element("h1", "", post.title), element("p", "post-intro", post.summary));
    const body = renderBody(post.body);
    article.append(header, body);
    container.append(article);
    if (body.querySelector(".learning-image")) {
      const initialPixelRatio = window.devicePixelRatio || 1;
      window.addEventListener("resize", () => {
        // Keep the image limit from shrinking in CSS pixels as the browser zooms in.
        const zoom = (window.devicePixelRatio || 1) / initialPixelRatio;
        body.style.setProperty("--post-image-zoom", String(zoom));
      });
    }
  }

  const recent = document.getElementById("recent-posts");
  if (recent) renderRecent(recent);
  const feed = document.getElementById("learning-posts");
  if (feed) renderFeed(feed);
  const murmur = document.getElementById("murmur-posts");
  if (murmur) renderTimeline(murmur, posts.filter((post) => post.section === "murmur"), "条", "还没有碎碎念。");
  const detail = document.getElementById("post-detail");
  if (detail) renderDetail(detail);
})();
