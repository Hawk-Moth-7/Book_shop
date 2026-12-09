// Общие функции для работы с сервером. Подключается на всех страницах.

// Токен сессии после входа хранится в localStorage.
function getToken() {
    return localStorage.getItem("sessionToken") || "";
}

function saveSession(token, name) {
    localStorage.setItem("sessionToken", token);
    localStorage.setItem("sessionName", name);
}

function clearSession() {
    localStorage.removeItem("sessionToken");
    localStorage.removeItem("sessionName");
}

function userName() {
    return localStorage.getItem("sessionName") || "";
}

// Запрос к серверу: добавляет токен и показывает понятные ошибки.
async function apiFetch(path, options = {}) {
    const headers = options.headers || {};
    if (getToken()) headers["Authorization"] = "Bearer " + getToken();
    if (options.body) headers["Content-Type"] = "application/json";

    let response;
    try {
        response = await fetch("/api" + path, Object.assign({}, options, { headers: headers }));
    } catch (e) {
        throw new Error("Сервер не отвечает. Запустите его командой python server.py");
    }

    let data = null;
    try {
        data = await response.json();
    } catch (e) {
        // у ответа нет тела — ниже покажем просто номер ошибки
    }

    if (!response.ok) {
        throw new Error(data && data.detail ? data.detail : "Ошибка сервера " + response.status);
    }
    return data;
}

// Экранирование текста, который подставляем в разметку.
function escapeHtml(text) {
    return String(text)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
}

// Дата «2026-11-24 18:30:00» превращается в «24.11.2026».
function formatDate(iso) {
    const day = String(iso || "").split(" ")[0];
    const parts = day.split("-");
    return parts.length === 3 ? parts[2] + "." + parts[1] + "." + parts[0] : day;
}

// В меню «Войти» превращается в «Профиль», если пользователь вошёл.
function updateNav() {
    const link = document.querySelector('nav a[href="login.html"]');
    if (link && getToken()) {
        link.href = "profile.html";
        link.textContent = userName() ? "Профиль: " + userName() : "Профиль";
    }
}

document.addEventListener("DOMContentLoaded", updateNav);
