const list = document.getElementById("list");
const form = document.getElementById("add");
const note = document.getElementById("note");
const tabs = document.querySelectorAll("[data-filter]");
let books = [];
let filter = "all";

const esc = s => String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));

async function api(url, method = "GET", body) {
  const res = await fetch(url, {
    method,
    headers: {"Content-Type": "application/json"},
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

function row(b) {
  const stars = [1, 2, 3, 4, 5].map(n =>
    `<button class="star${n <= b.rating ? " lit" : ""}" data-n="${n}" aria-label="Rate ${n} of 5">★</button>`
  ).join("");
  return `<li class="book ${b.status}" data-id="${b.id}">
    <div class="strip"></div>
    <div><div class="title">${esc(b.title)}</div><div class="author">${esc(b.author || "Unknown author")}</div></div>
    <select aria-label="Status">
      <option value="want"${b.status === "want" ? " selected" : ""}>Want to read</option>
      <option value="reading"${b.status === "reading" ? " selected" : ""}>Reading</option>
      <option value="done"${b.status === "done" ? " selected" : ""}>Finished</option>
    </select>
    <div class="stars">${stars}</div>
    <button class="del" aria-label="Remove ${esc(b.title)}">Remove</button>
  </li>`;
}

function render() {
  const counts = {all: books.length, want: 0, reading: 0, done: 0};
  books.forEach(b => counts[b.status]++);
  tabs.forEach(t => {
    t.querySelector("span").textContent = counts[t.dataset.filter];
    t.classList.toggle("on", t.dataset.filter === filter);
  });
  const shown = filter === "all" ? books : books.filter(b => b.status === filter);
  list.innerHTML = shown.length
    ? shown.map(row).join("")
    : `<li class="empty">Nothing here yet. Add a book to start your shelf.</li>`;
}

async function update(id, changes) {
  try {
    const saved = await api(`/api/books/${id}`, "PATCH", changes);
    books = books.map(b => (b.id === id ? saved : b));
    note.textContent = "";
    render();
  } catch (err) {
    note.textContent = err.message;
  }
}

form.addEventListener("submit", async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  try {
    const created = await api("/api/books", "POST", data);
    books.unshift(created);
    form.reset();
    note.textContent = "";
    render();
  } catch (err) {
    note.textContent = err.message;
  }
});

tabs.forEach(t => t.addEventListener("click", () => {
  filter = t.dataset.filter;
  render();
}));

list.addEventListener("click", async e => {
  const li = e.target.closest(".book");
  if (!li) return;
  const id = Number(li.dataset.id);
  const book = books.find(b => b.id === id);
  if (e.target.classList.contains("star")) {
    const n = Number(e.target.dataset.n);
    update(id, {rating: n === book.rating ? 0 : n});
  } else if (e.target.classList.contains("del")) {
    try {
      await api(`/api/books/${id}`, "DELETE");
      books = books.filter(b => b.id !== id);
      render();
    } catch (err) {
      note.textContent = err.message;
    }
  }
});

list.addEventListener("change", e => {
  if (e.target.tagName !== "SELECT") return;
  update(Number(e.target.closest(".book").dataset.id), {status: e.target.value});
});

api("/api/books").then(data => {
  books = data;
  render();
}).catch(err => {
  note.textContent = err.message;
});
