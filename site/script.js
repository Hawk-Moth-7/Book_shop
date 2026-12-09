// Сайт «Читающие мотыльки».
// ПР3: данные берутся с сервера (FastAPI + SQLite), формы отправляются по-настоящему.
// Общие функции запросов — в api.js.

document.addEventListener("DOMContentLoaded", function () {

    // ---------- проверка полей ----------

    // возвращает текст ошибки для поля ("" — если всё хорошо)
    function fieldError(field) {
        const value = field.value.trim();

        if (field.required && value === "") {
            return "Заполните это поле.";
        }

        if (field.name === "name" && value !== "" && value.length < 2) {
            return "Имя слишком короткое.";
        }

        if (field.name === "email" && value !== "") {
            // простая проверка «что-то@что-то.что-то», для наших задач хватает
            if (!/^\S+@\S+\.\S+$/.test(value)) {
                return "Проверьте адрес почты, кажется, в нём опечатка.";
            }
        }

        if (field.name === "password" && value !== "" && value.length < 6) {
            return "Пароль — минимум 6 символов.";
        }

        if (field.name === "message" && value !== "" && value.length < 10) {
            return "Напишите чуть подробнее, минимум 10 символов.";
        }

        if (field.name === "maxPrice" && value !== "") {
            const price = Number(value);
            if (!Number.isInteger(price) || price < 1 || price > 100000) {
                return "Цена — целое число от 1 до 100 000.";
            }
        }

        return "";
    }

    // выводим ошибку под полем (span ищем по id err-имя_поля)
    function showError(field, text) {
        const box = document.getElementById("err-" + field.name);
        if (box) {
            box.textContent = text;
        }
        field.setAttribute("aria-invalid", text ? "true" : "false");
    }

    // проверяет все поля формы, при ошибках ставит курсор в первое плохое
    function validateForm(form) {
        let ok = true;
        let firstBad = null;

        form.querySelectorAll("input[name], textarea[name]").forEach(field => {
            const text = fieldError(field);
            showError(field, text);
            if (text) {
                ok = false;
                if (!firstBad) firstBad = field;
            }
        });

        if (firstBad) firstBad.focus();
        return ok;
    }

    // проверка «на лету»: на выходе из поля всегда,
    // при вводе — если поле уже помечено как ошибочное
    function watchFields(form) {
        form.querySelectorAll("input[name], textarea[name]").forEach(field => {
            field.addEventListener("blur", () => {
                showError(field, fieldError(field));
            });

            field.addEventListener("input", () => {
                if (field.getAttribute("aria-invalid") === "true") {
                    showError(field, fieldError(field));
                }
            });
        });
    }

    // ---------- карточка книги (каталог, главная) ----------

    function bookCard(book) {
        const li = document.createElement("li");
        li.dataset.id = book.id;
        li.dataset.title = book.title;
        li.dataset.author = book.author;
        li.dataset.genre = book.genre;
        li.dataset.price = book.price;
        li.dataset.year = book.year;

        li.innerHTML =
            '<article class="card">' +
            '<a href="book.html?id=' + book.id + '">' +
            '<img src="' + escapeHtml(book.cover) + '" alt="Обложка «' + escapeHtml(book.title) +
            '», ' + escapeHtml(book.author) + '" width="200" height="300"></a>' +
            '<h3><a href="book.html?id=' + book.id + '">' + escapeHtml(book.title) + "</a></h3>" +
            '<p class="muted">' + escapeHtml(book.author) + "</p>" +
            '<p class="price">' + book.price + " ₽</p>" +
            "</article>";

        return li;
    }

    // ---------- форма обратной связи (контакты): теперь уходит на сервер ----------

    const feedback = document.getElementById("feedback-form");

    if (feedback) {
        watchFields(feedback);

        feedback.addEventListener("submit", async event => {
            event.preventDefault();

            const result = document.getElementById("form-result");
            if (result) result.hidden = true;

            if (!validateForm(feedback)) return;

            const payload = {
                name: feedback.elements.name.value.trim(),
                email: feedback.elements.email.value.trim(),
                message: feedback.elements.message.value.trim()
            };

            feedback.querySelector("button[type=submit]").disabled = true;

            try {
                const answer = await apiFetch("/feedback", {
                    method: "POST",
                    body: JSON.stringify(payload)
                });

                if (result) {
                    result.className = "success";
                    result.textContent = "Спасибо, " + payload.name + "! " + answer.message;
                    result.hidden = false;
                }
                feedback.reset();
            } catch (error) {
                if (result) {
                    result.className = "error";
                    result.textContent = "Не получилось отправить: " + error.message;
                    result.hidden = false;
                }
            } finally {
                feedback.querySelector("button[type=submit]").disabled = false;
            }
        });
    }

    // ---------- каталог: книги приходят с сервера ----------

    const filters = document.getElementById("filters");

    if (filters) {
        watchFields(filters);

        const list = document.getElementById("book-list");
        const genreSelect = filters.elements.genre;
        let books = [];
        let cards = [];

        function apply() {
            const genre = genreSelect.value;
            const author = filters.elements.author.value.trim().toLowerCase();
            const maxPrice = filters.elements.maxPrice.value.trim();

            let shown = 0;

            cards.forEach(card => {
                let show = true;

                if (genre && card.dataset.genre !== genre) show = false;
                if (maxPrice && Number(card.dataset.price) > Number(maxPrice)) show = false;
                if (author && !card.dataset.author.toLowerCase().includes(author)) show = false;

                card.hidden = !show;
                if (show) shown++;
            });

            // сортировка: просто переставляем li в списке
            const sort = filters.elements.sort.value;
            cards.sort((a, b) => {
                if (sort === "price-asc") return Number(a.dataset.price) - Number(b.dataset.price);
                if (sort === "price-desc") return Number(b.dataset.price) - Number(a.dataset.price);
                if (sort === "year") return Number(a.dataset.year) - Number(b.dataset.year);
                return a.dataset.title.localeCompare(b.dataset.title, "ru");
            });
            cards.forEach(card => list.append(card));

            document.getElementById("catalog-count").textContent =
                "Показано книг: " + shown + " из " + cards.length;
            document.getElementById("catalog-empty").hidden = shown !== 0;
        }

        function fillGenres() {
            const unique = [...new Set(books.map(book => book.genre))];
            unique.sort((a, b) => a.localeCompare(b, "ru"));
            unique.forEach(genre => {
                const option = document.createElement("option");
                option.textContent = genre;
                genreSelect.append(option);
            });
        }

        function showListError(message) {
            list.innerHTML = "";
            const li = document.createElement("li");
            li.className = "muted";
            li.textContent = "Не удалось загрузить книги: " + message;
            const again = document.createElement("button");
            again.type = "button";
            again.className = "btn alt";
            again.textContent = "Повторить";
            again.addEventListener("click", loadBooks);
            li.append(" ", again);
            list.append(li);
        }

        async function loadBooks() {
            list.innerHTML = "";
            const loading = document.createElement("li");
            loading.className = "muted";
            loading.textContent = "Загружаем книги с сервера…";
            list.append(loading);

            try {
                const answer = await apiFetch("/books");
                books = answer.books;

                list.innerHTML = "";
                cards = books.map(bookCard);
                cards.forEach(card => list.append(card));

                // список жанров тоже из базы, а не вписан руками
                fillGenres();
                apply();
            } catch (error) {
                showListError(error.message);
            }
        }

        filters.addEventListener("submit", event => {
            event.preventDefault();
            if (validateForm(filters)) apply();
        });

        filters.addEventListener("reset", () => {
            // reset очищает поля не сразу, поэтому применяем фильтр с задержкой
            setTimeout(apply, 0);
        });

        filters.elements.sort.addEventListener("change", apply);

        loadBooks();
    }

    // ---------- главная: «книги месяца» тоже из базы ----------

    const featuredList = document.getElementById("featured-list");

    if (featuredList) {
        apiFetch("/books")
            .then(answer => {
                featuredList.innerHTML = "";
                answer.books
                    .filter(book => book.featured === 1)
                    .forEach(book => featuredList.append(bookCard(book)));
            })
            .catch(error => {
                featuredList.innerHTML = "";
                const li = document.createElement("li");
                li.className = "muted";
                li.textContent = "Не удалось загрузить «книги месяца»: " + error.message;
                featuredList.append(li);
            });
    }

    // ---------- страница книги: book.html?id=… ----------

    const article = document.querySelector("article.book");

    if (article) {
        const status = document.getElementById("book-status");
        const params = new URLSearchParams(location.search);
        const id = Number(params.get("id"));
        let book = null;

        function showStatus(text, state) {
            status.textContent = text;
            status.dataset.state = state;
            status.hidden = !text;
        }

        async function loadBook() {
            if (!Number.isInteger(id) || id < 1) {
                article.hidden = true;
                document.getElementById("book-not-found").hidden = false;
                return;
            }

            try {
                const answer = await apiFetch("/books/" + id);
                book = answer.book;
            } catch (error) {
                // 404 — книги правда нет, остальное — проблема связи с сервером
                if (error.message.indexOf("404") !== -1 || error.message.indexOf("не найдена") !== -1) {
                    article.hidden = true;
                    document.getElementById("book-not-found").hidden = false;
                } else {
                    showStatus("Не удалось загрузить книгу: " + error.message, "error");
                }
                return;
            }

            // заполняем страницу данными из базы
            document.title = book.title + " — Читающие мотыльки";
            document.getElementById("crumb-title").textContent = book.title;
            document.getElementById("book-title").textContent = book.title;
            document.getElementById("book-author").textContent = book.author;
            document.getElementById("book-desc").textContent = book.description;
            document.getElementById("spec-author").textContent = book.author;
            document.getElementById("spec-genre").textContent = book.genre;
            document.getElementById("spec-year").textContent = book.year;
            document.getElementById("spec-pages").textContent = book.pages;
            document.getElementById("book-price").textContent = book.price + " ₽";

            const cover = document.getElementById("book-cover");
            cover.src = book.cover;
            cover.alt = "Обложка «" + book.title + "», " + book.author;

            // кнопка «прочитать позже» получает данные книги с сервера
            const laterBtn = document.getElementById("later-btn");
            laterBtn.dataset.book = String(book.id);
            refreshLaterBtn();
        }

        // добавление в корзину: корзина лежит в localStorage, заказ создаётся после входа
        document.getElementById("cart-btn").addEventListener("click", () => {
            if (!book) return;

            const cart = readCart();
            const found = cart.find(item => item.id === book.id);
            if (found) found.qty = Math.min(99, found.qty + 1);
            else cart.push({ id: book.id, qty: 1 });

            writeCart(cart);
            location.href = "cart.html";
        });

        loadBook();
    }

    // ---------- корзина ----------

    const cartTable = document.querySelector("table.cart");

    // содержимое корзины лежит в localStorage: [{ id: 1, qty: 2 }, …]
    function readCart() {
        try {
            const list = JSON.parse(localStorage.getItem("cartBooks"));
            return Array.isArray(list) ? list.filter(item => item.id && item.qty > 0) : [];
        } catch (e) {
            return [];
        }
    }

    function writeCart(list) {
        localStorage.setItem("cartBooks", JSON.stringify(list));
    }

    if (cartTable) {
        const tbody = cartTable.querySelector("tbody");
        const totalEl = document.getElementById("total");
        const emptyMsg = document.getElementById("cart-empty");
        const emptyMsg2 = document.getElementById("cart-empty-table");
        const wrapper = document.getElementById("cart-wrapper");
        const checkoutBtn = document.getElementById("checkout-btn");
        const loginMsg = document.getElementById("cart-login-msg");
        const successMsg = document.getElementById("cart-success");
        const errorMsg = document.getElementById("cart-error");

        function hideMessages() {
            loginMsg.hidden = true;
            successMsg.hidden = true;
            errorMsg.hidden = true;
        }

        function recalc() {
            let total = 0;

            tbody.querySelectorAll("tr").forEach(row => {
                const input = row.querySelector("input[type=number]");
                const sumCell = row.querySelector(".sum");

                let qty = Math.floor(Number(input.value));
                if (!qty || qty < 1) qty = 1; // если стёрли число или ввели ерунду — считаем, что 1
                input.value = qty;

                const sum = Number(row.dataset.p) * qty;
                sumCell.textContent = sum + " ₽";
                total += sum;
            });

            totalEl.textContent = total + " ₽";
        }

        function renderCart(byId) {
            const items = readCart();

            if (items.length === 0) {
                wrapper.hidden = true;
                emptyMsg.hidden = false;
                emptyMsg2.hidden = true;
                tbody.innerHTML = "";
                return;
            }

            wrapper.hidden = false;
            emptyMsg.hidden = true;
            emptyMsg2.hidden = true;
            tbody.innerHTML = "";

            items.forEach(item => {
                const book = byId[item.id];
                if (!book) return; // книги с таким номером больше нет в базе

                const tr = document.createElement("tr");
                tr.dataset.p = book.price;
                tr.innerHTML =
                    '<td><img src="' + escapeHtml(book.cover) + '" alt="Обложка «' +
                    escapeHtml(book.title) + '»" width="40" height="60"></td>' +
                    '<td><a href="book.html?id=' + book.id + '">' + escapeHtml(book.title) + "</a>" +
                    '<br><span class="muted">' + escapeHtml(book.author) + "</span></td>" +
                    "<td>" + book.price + " ₽</td>" +
                    '<td><input type="number" min="1" max="99" value="' + item.qty +
                    '" aria-label="Количество"></td>' +
                    '<td class="sum"></td>' +
                    '<td><button class="link" type="button">Убрать</button></td>';

                tr.querySelector("input").addEventListener("input", () => {
                    let qty = Math.floor(Number(tr.querySelector("input").value));
                    if (!qty || qty < 1) qty = 1;
                    item.qty = qty;
                    writeCart(readCart().map(x => x.id === item.id ? { id: x.id, qty: qty } : x));
                    recalc();
                });

                tr.querySelector("button.link").addEventListener("click", () => {
                    writeCart(readCart().filter(x => x.id !== item.id));
                    renderCart(byId);
                });

                tbody.append(tr);
            });

            recalc();
        }

        checkoutBtn.addEventListener("click", async () => {
            hideMessages();

            if (!getToken()) {
                // права проверяет и сервер: без токена заказ он не примет
                loginMsg.hidden = false;
                return;
            }

            const items = readCart().map(item => ({ book_id: item.id, quantity: item.qty }));
            if (items.length === 0) return;

            checkoutBtn.disabled = true;

            try {
                const answer = await apiFetch("/orders", {
                    method: "POST",
                    body: JSON.stringify({ items: items })
                });

                writeCart([]);
                renderCart({});
                successMsg.textContent = "Заказ оформлен: № " + answer.order_ids.join(", № ") +
                    ". Сумма " + answer.total + " ₽. Все заказы видны в профиле.";
                successMsg.hidden = false;
            } catch (error) {
                errorMsg.textContent = "Заказ не оформлен: " + error.message;
                errorMsg.hidden = false;
            } finally {
                checkoutBtn.disabled = false;
            }
        });

        apiFetch("/books")
            .then(answer => {
                const byId = {};
                answer.books.forEach(book => { byId[book.id] = book; });
                renderCart(byId);
                renderCompare(answer.books);
            })
            .catch(error => {
                emptyMsg.hidden = true;
                wrapper.hidden = true;
                emptyMsg2.textContent = "Корзина не загрузилась: " + error.message;
                emptyMsg2.hidden = false;
            });
    }

    // ---------- сравнение книг на странице корзины (данные с сервера) ----------

    function renderCompare(books) {
        const box = document.getElementById("compare");
        if (!box) return;

        const chosen = books.slice(0, 3);
        if (chosen.length === 0) {
            box.hidden = true;
            return;
        }

        const rows = [
            ["Автор", b => escapeHtml(b.author)],
            ["Жанр", b => escapeHtml(b.genre)],
            ["Год", b => b.year],
            ["Страниц", b => b.pages],
            ["Цена", b => b.price + " ₽"]
        ];

        box.innerHTML =
            '<table class="spec cmp"><thead><tr>' +
            '<th scope="col"><span class="sr-only">Характеристики</span></th>' +
            chosen.map(b => '<th scope="col"><a href="book.html?id=' + b.id + '">' +
                escapeHtml(b.title) + "</a></th>").join("") +
            "</tr></thead><tbody>" +
            rows.map(row => '<tr><th scope="row">' + row[0] + "</th>" +
                chosen.map(b => "<td>" + row[1](b) + "</td>").join("") + "</tr>").join("") +
            "</tbody></table>";
    }

    // ---------- «прочитать позже»: осталось в localStorage, для неё сервер не нужен ----------

    function readLater() {
        try {
            return JSON.parse(localStorage.getItem("laterBooks")) || [];
        } catch (e) {
            return []; // если в хранилище оказалась ерунда — начинаем с чистого списка
        }
    }

    function writeLater(list) {
        localStorage.setItem("laterBooks", JSON.stringify(list));
    }

    const laterBtn = document.getElementById("later-btn");

    if (laterBtn) {
        function refreshLaterBtn() {
            const id = laterBtn.dataset.book;
            const inList = readLater().some(item => item.id === id);
            laterBtn.textContent = inList ? "Убрать из «прочитать позже»" : "Отложить на потом";
        }

        laterBtn.addEventListener("click", () => {
            const id = laterBtn.dataset.book;
            const book = {
                id: id,
                title: document.getElementById("book-title").textContent,
                author: document.getElementById("book-author").textContent,
                price: document.getElementById("book-price").textContent,
                cover: document.getElementById("book-cover").getAttribute("src"),
                href: "book.html?id=" + id
            };

            const list = readLater();
            const index = list.findIndex(item => item.id === id);

            if (index === -1) list.push(book);
            else list.splice(index, 1);

            writeLater(list);
            refreshLaterBtn();
        });
    }

    // страница «прочитать позже»
    const laterListEl = document.getElementById("later-list");

    if (laterListEl) {
        const emptyMsg = document.getElementById("later-empty");
        const countEl = document.getElementById("later-count");

        function renderLater() {
            const list = readLater();
            laterListEl.innerHTML = "";
            countEl.textContent = "Отложено книг: " + list.length;

            if (list.length === 0) {
                emptyMsg.hidden = false;
                return;
            }
            emptyMsg.hidden = true;

            list.forEach(book => {
                const li = document.createElement("li");
                li.innerHTML =
                    '<article class="card">' +
                    '<a href="' + escapeHtml(book.href) + '"><img src="' + escapeHtml(book.cover) +
                    '" alt="Обложка «' + escapeHtml(book.title) + '»" width="200" height="300"></a>' +
                    '<h3><a href="' + escapeHtml(book.href) + '">' + escapeHtml(book.title) + "</a></h3>" +
                    '<p class="muted">' + escapeHtml(book.author) + "</p>" +
                    '<p class="price">' + escapeHtml(book.price) + "</p>" +
                    '<button class="link" type="button">Убрать из списка</button>' +
                    "</article>";

                li.querySelector("button").addEventListener("click", () => {
                    writeLater(readLater().filter(item => item.id !== book.id));
                    renderLater();
                });

                laterListEl.append(li);
            });
        }

        renderLater();
    }

    // ---------- вход ----------

    const loginForm = document.getElementById("login-form");

    if (loginForm) {
        watchFields(loginForm);

        loginForm.addEventListener("submit", async event => {
            event.preventDefault();

            const errorBox = document.getElementById("login-error");
            errorBox.hidden = true;

            if (!validateForm(loginForm)) return;

            try {
                const answer = await apiFetch("/login", {
                    method: "POST",
                    body: JSON.stringify({
                        email: loginForm.elements.email.value.trim(),
                        password: loginForm.elements.password.value
                    })
                });

                saveSession(answer.token, answer.user.name);
                location.href = "profile.html";
            } catch (error) {
                errorBox.textContent = error.message;
                errorBox.hidden = false;
            }
        });
    }

    // ---------- регистрация ----------

    const registerForm = document.getElementById("register-form");

    if (registerForm) {
        watchFields(registerForm);

        registerForm.addEventListener("submit", async event => {
            event.preventDefault();

            const errorBox = document.getElementById("register-error");
            errorBox.hidden = true;

            if (!validateForm(registerForm)) return;

            try {
                const answer = await apiFetch("/register", {
                    method: "POST",
                    body: JSON.stringify({
                        name: registerForm.elements.name.value.trim(),
                        email: registerForm.elements.email.value.trim(),
                        password: registerForm.elements.password.value
                    })
                });

                // после регистрации сразу входим
                saveSession(answer.token, answer.user.name);
                location.href = "profile.html";
            } catch (error) {
                errorBox.textContent = error.message;
                errorBox.hidden = false;
            }
        });
    }

    // ---------- личный кабинет ----------

    const profileBox = document.getElementById("profile-box");

    if (profileBox) {
        // без входа на страницу не пускаем: содержимое закрытое
        if (!getToken()) {
            location.href = "login.html";
            return;
        }

        const status = document.getElementById("profile-status");
        const ordersBody = document.getElementById("orders-body");
        const ordersEmpty = document.getElementById("orders-empty");

        apiFetch("/me")
            .then(answer => {
                document.getElementById("profile-name").textContent = answer.user.name;
                document.getElementById("profile-email").textContent = answer.user.email;
                document.getElementById("profile-since").textContent = formatDate(answer.user.created_at);
            })
            .catch(error => {
                status.textContent = "Не удалось загрузить профиль: " + error.message;
                status.dataset.state = "error";
                status.hidden = false;
            });

        apiFetch("/my-orders")
            .then(answer => {
                if (answer.orders.length === 0) {
                    ordersEmpty.hidden = false;
                    return;
                }

                answer.orders.forEach(order => {
                    const tr = document.createElement("tr");
                    tr.innerHTML =
                        "<td>№ " + order.id + "</td>" +
                        '<td data-label="Книга">' + escapeHtml(order.title) + "</td>" +
                        '<td class="muted" data-label="Автор">' + escapeHtml(order.author) + "</td>" +
                        '<td data-label="Количество">' + order.quantity + "</td>" +
                        '<td data-label="Сумма">' + order.total_price + " ₽</td>" +
                        '<td data-label="Статус">' + escapeHtml(order.status) + "</td>" +
                        "<td>" + formatDate(order.created_at) + "</td>";
                    ordersBody.append(tr);
                });
            })
            .catch(error => {
                ordersEmpty.textContent = "Заказы не загрузились: " + error.message;
                ordersEmpty.hidden = false;
            });

        document.getElementById("logout-btn").addEventListener("click", async () => {
            try {
                await apiFetch("/logout", { method: "POST", body: "{}" });
            } catch (e) {
                // сессия может быть уже недействительна — выходим в любом случае
            }
            clearSession();
            location.href = "main.html";
        });
    }

    // ---------- карта на странице контактов ----------
    // координаты спрашиваем у Nominatim, саму карту показывает виджет Яндекса

    const mapFrame = document.getElementById("map-frame");

    if (mapFrame) {
        const status = document.getElementById("map-status");
        mapFrame.hidden = true;

        function say(text) {
            status.textContent = text;
            status.hidden = text === "";
        }

        function loadMap() {
            status.innerHTML = ""; // убираем кнопку «Повторить», если она была
            say("Загружаем адрес магазина…");

            if (!navigator.onLine) {
                say("Нет сети. Адрес магазина: Санкт-Петербург, пр. Ветеранов, 155 — он указан выше.");
                return;
            }

            fetch("https://nominatim.openstreetmap.org/reverse?lat=59.835862&lon=30.129279&zoom=18&format=json")
                .then(response => response.json())
                .then(place => {
                    if (!place || place.error) {
                        throw new Error("адрес не найден");
                    }

                    // координаты из ответа подставляем в адрес виджета Яндекса
                    const point = place.lon + "," + place.lat;
                    mapFrame.src = "https://yandex.ru/map-widget/v1/?ll=" + point +
                        "&z=17&pt=" + point + ",pm2rdm";
                    mapFrame.hidden = false;
                    say("");
                })
                .catch(() => {
                    say("Карта не загрузилась. Проверьте сеть и попробуйте ещё раз.");

                    const again = document.createElement("button");
                    again.type = "button";
                    again.className = "btn";
                    again.textContent = "Повторить";
                    again.addEventListener("click", loadMap);
                    status.append(" ", again);
                });
        }

        loadMap();
    }
});
