// assistant.js — Trợ lý Gemini dùng chung cho khách, renter và QTV.

const Assistant = (() => {
  let messages;
  let input;
  let panel;
  let launcher;
  let note;
  let submitButton;
  let conversation = [];
  let availabilityNote = "Đang kiểm tra kết nối Gemini...";

  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function addMessage(text, sender) {
    const bubble = createElement("div", `assistant-message assistant-message-${sender}`);
    bubble.appendChild(createElement("p", "", text));
    messages.appendChild(bubble);
    messages.scrollTop = messages.scrollHeight;
  }

  async function submit(query) {
    const text = query.trim();
    if (!text || submitButton.disabled) return;
    addMessage(text, "user");
    input.value = "";

    const recent = [...conversation, { role: "user", text }].slice(-10);
    if (recent[0]?.role === "model") recent.shift();
    input.disabled = true;
    submitButton.disabled = true;
    note.textContent = "Gemini đang trả lời...";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35000);
    try {
      const result = await Auth.request("/api/assistant/chat", {
        method: "POST",
        body: JSON.stringify({ messages: recent }),
        signal: controller.signal,
      });
      conversation = [...recent, { role: "model", text: result.answer }].slice(-10);
      if (conversation[0]?.role === "model") conversation.shift();
      addMessage(result.answer, "assistant");
    } catch (error) {
      addMessage(error.name === "AbortError"
        ? "Gemini phản hồi quá lâu nên đã dừng chờ. Hãy thử lại; nếu vẫn bị, kiểm tra kết nối mạng và log máy chủ."
        : error.message || "Không thể kết nối với Gemini. Vui lòng thử lại.", "assistant");
    } finally {
      clearTimeout(timeout);
      input.disabled = false;
      submitButton.disabled = false;
      note.textContent = availabilityNote;
      input.focus();
    }
  }

  function mount() {
    launcher = createElement("button", "assistant-launcher", "✦ Trợ lý");
    launcher.type = "button";
    launcher.setAttribute("aria-label", "Mở trợ lý PlayCloud");
    launcher.setAttribute("aria-expanded", "false");

    panel = createElement("section", "assistant-panel");
    panel.hidden = true;
    panel.setAttribute("aria-label", "Trợ lý PlayCloud");
    panel.innerHTML = `
      <div class="assistant-header">
        <div><strong>✦ Trợ lý PlayCloud</strong><small>Gemini · Cloud gaming & vận hành</small></div>
        <button type="button" class="assistant-close" aria-label="Đóng trợ lý">×</button>
      </div>
      <div class="assistant-note" role="status" aria-live="polite">${availabilityNote}</div>
      <div class="assistant-messages" role="log" aria-live="polite"></div>
      <form class="assistant-form">
        <label class="assistant-sr-only" for="assistantInput">Nhập câu hỏi</label>
        <input id="assistantInput" name="message" maxlength="1200" placeholder="Hỏi Gemini về PlayCloud..." autocomplete="off" required />
        <button type="submit" aria-label="Gửi câu hỏi">Gửi</button>
      </form>`;

    document.body.append(launcher, panel);
    messages = panel.querySelector(".assistant-messages");
    input = panel.querySelector("#assistantInput");
    note = panel.querySelector(".assistant-note");
    submitButton = panel.querySelector(".assistant-form button");

    const isAdmin = Auth.isAdmin();
    const welcome = isAdmin
      ? "Chào QTV! Mình có thể phân tích doanh thu gộp đã xác nhận, đơn chờ đối soát, ticket hỗ trợ và gợi ý kế hoạch vận hành. Ví dụ: “Phân tích doanh thu 30 ngày qua” hoặc “Đề xuất cách tăng tỷ lệ thuê”."
      : "Chào bạn! Mình có thể tư vấn chọn cấu hình, ước tính giá thuê, hướng dẫn thanh toán và xử lý các vấn đề kết nối. Ví dụ: “Chơi game AAA nên chọn máy nào?” hoặc “Ping cao thì thử gì trước?”.";
    addMessage(welcome, "assistant");

    Auth.request("/api/assistant/status")
      .then((result) => {
        availabilityNote = result.available
          ? "Đang dùng Gemini · nội dung câu hỏi được gửi tới Gemini để xử lý."
          : "Gemini chưa được cấu hình trên máy chủ.";
        note.textContent = availabilityNote;
      })
      .catch(() => {
        availabilityNote = "Không thể kiểm tra kết nối với máy chủ Gemini.";
        note.textContent = availabilityNote;
      });

    const closeButton = panel.querySelector(".assistant-close");
    function setOpen(open) {
      panel.hidden = !open;
      launcher.setAttribute("aria-expanded", String(open));
      if (open) input.focus();
    }

    launcher.addEventListener("click", () => setOpen(panel.hidden));
    closeButton.addEventListener("click", () => setOpen(false));
    panel.querySelector(".assistant-form").addEventListener("submit", (event) => {
      event.preventDefault();
      void submit(input.value);
    });
  }

  return { mount };
})();
