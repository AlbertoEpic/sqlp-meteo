export {};

interface Post {
  title: string;
  description?: string;
  url: string;
  tags?: string[];
}

const dialog = document.querySelector<HTMLDialogElement>("#command-palette");
const trigger = document.querySelector<HTMLButtonElement>("#command-palette-trigger");
const close = document.querySelector<HTMLButtonElement>("#command-palette-close");
const input = document.querySelector<HTMLInputElement>("#command-palette-input");
const defaults = document.querySelector<HTMLElement>("#command-palette-default");
const results = document.querySelector<HTMLElement>("#command-palette-search-results");
const status = document.querySelector<HTMLElement>("#command-palette-status");
const theme = document.querySelector<HTMLButtonElement>("[data-palette-theme]");
const themes = document.querySelector<HTMLElement>("#command-palette-themes");

if (dialog && trigger && close && input && defaults && results && status && theme && themes) {
  const palette = dialog;
  const search = input;
  const defaultItems = defaults;
  const searchResults = results;
  const message = status;
  const themeItems = themes;
  let choosingTheme = false;
  let posts: Post[] | undefined;
  let request: Promise<Post[]> | undefined;
  let sequence = 0;
  let timer: ReturnType<typeof setTimeout>;

  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const open = () => {
    if (palette.open) return;
    palette.showModal();
    search.focus();
  };
  const reset = () => {
    sequence++;
    clearTimeout(timer);
    search.value = "";
    defaultItems.hidden = false;
    searchResults.hidden = true;
    searchResults.replaceChildren();
    message.hidden = true;
    themeItems.hidden = true;
    choosingTheme = false;
    search.placeholder = "Buscar publicaciones y páginas";
  };
  const loadPosts = () => {
    if (!request) {
      request = fetch("/api/sqlp/posts").then(async response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error("Índice de publicaciones no válido");
        return data.filter((item): item is Post =>
          typeof item === "object" && item !== null &&
          typeof item.title === "string" && typeof item.url === "string" &&
          (item.description === undefined || typeof item.description === "string") &&
          (item.tags === undefined || (Array.isArray(item.tags) && item.tags.every((tag: unknown) => typeof tag === "string"))) &&
          item.url.startsWith("/posts/") && !item.url.startsWith("//")
        );
      }).catch(error => {
        request = undefined;
        throw error;
      });
    }
    return request;
  };
  const runSearch = async () => {
    const query = normalize(search.value.trim());
    const current = ++sequence;
    if (choosingTheme) {
      themeItems.querySelectorAll<HTMLButtonElement>("[data-sqlp-theme]").forEach(button => {
        button.hidden = !normalize(button.textContent || "").includes(query);
      });
      return;
    }
    searchResults.replaceChildren();
    defaultItems.hidden = Boolean(query);
    searchResults.hidden = !query;
    message.hidden = !query;
    if (!query) return;

    const section = document.createElement("section");
    const title = document.createElement("h3");
    title.textContent = "Páginas y acciones";
    section.append(title);
    defaultItems.querySelectorAll<HTMLAnchorElement | HTMLButtonElement>("a, button").forEach(item => {
      if (normalize(item.textContent || "").includes(query)) section.append(item.cloneNode(true));
    });
    if (section.childElementCount > 1) searchResults.append(section);

    message.textContent = "Buscando publicaciones…";
    try {
      posts ??= await loadPosts();
      if (current !== sequence || !palette.open) return;
      const matches = posts.filter(post => normalize([post.title, post.description, ...(post.tags || [])].join(" ")).includes(query)).slice(0, 50);
      if (matches.length) {
        const postSection = document.createElement("section");
        const heading = document.createElement("h3");
        heading.textContent = "Publicaciones";
        postSection.append(heading);
        for (const post of matches) {
          const link = document.createElement("a");
          link.href = new URL(post.url, "https://www.soloquedalopeor.com").href;
          link.textContent = post.title;
          postSection.append(link);
        }
        searchResults.append(postSection);
      }
      message.textContent = searchResults.childElementCount ? "" : "No se han encontrado resultados.";
      message.hidden = !message.textContent;
    } catch (error) {
      if (current !== sequence || !palette.open) return;
      console.error("No se pudieron cargar las publicaciones de SQLP:", error);
      message.textContent = "No se pudieron cargar las publicaciones. Vuelve a intentarlo.";
    }
  };

  trigger.addEventListener("click", open);
  close.addEventListener("click", () => palette.close());
  palette.addEventListener("close", reset);
  palette.addEventListener("click", event => {
    if (event.target === palette) palette.close();
    const target = event.target;
    if (target instanceof Element && target.closest("[data-palette-theme]")) {
      document.getElementById("theme-toggle")?.click();
      palette.close();
    } else if (target instanceof Element && target.closest("[data-palette-choose-theme]")) {
      sequence++;
      clearTimeout(timer);
      choosingTheme = true;
      search.value = "";
      search.placeholder = "Buscar tema";
      defaultItems.hidden = true;
      searchResults.hidden = true;
      message.hidden = true;
      themeItems.hidden = false;
      themeItems.querySelectorAll<HTMLButtonElement>("[data-sqlp-theme]").forEach(button => {
        button.hidden = false;
        button.setAttribute("aria-pressed", String(button.dataset.sqlpTheme === document.documentElement.dataset.sqlpTheme));
      });
      search.focus();
    } else if (target instanceof Element && target.closest("[data-palette-back]")) {
      choosingTheme = false;
      themeItems.hidden = true;
      search.value = "";
      search.placeholder = "Buscar publicaciones y páginas";
      defaultItems.hidden = false;
      search.focus();
    } else if (target instanceof Element) {
      const selected = target.closest<HTMLButtonElement>("#command-palette-themes [data-sqlp-theme]");
      if (selected?.dataset.sqlpTheme) {
        document.documentElement.dataset.sqlpTheme = selected.dataset.sqlpTheme;
        try {
          localStorage.setItem("themePreference", `specific:${selected.dataset.sqlpTheme}`);
        } catch (error) {
          console.warn("No se pudo guardar el tema elegido:", error);
        }
        palette.close();
      }
    }
  });
  search.addEventListener("input", () => {
    sequence++;
    clearTimeout(timer);
    timer = setTimeout(runSearch, 150);
  });
  document.addEventListener("keydown", event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (palette.open) palette.close();
      else open();
      return;
    }
    if (!palette.open) return;
    if (event.key === "Escape") {
      event.preventDefault();
      palette.close();
      return;
    }
    const visible = choosingTheme ? themeItems : defaultItems.hidden ? searchResults : defaultItems;
    const items = Array.from(visible.querySelectorAll<HTMLAnchorElement | HTMLButtonElement>("a, button"))
      .filter(item => !item.hidden && !item.hasAttribute("data-palette-back"));
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!items.length) return;
      event.preventDefault();
      const index = items.indexOf(document.activeElement as HTMLAnchorElement | HTMLButtonElement);
      const next = index < 0 ? (event.key === "ArrowDown" ? 0 : items.length - 1) :
        (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
    } else if (event.key === "Enter" && document.activeElement === search && items.length) {
      event.preventDefault();
      items[0]?.click();
    }
  });
}
