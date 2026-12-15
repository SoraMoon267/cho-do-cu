// In-browser desktop mockup for an active renter session.

(function () {
  const root = document.getElementById("cloudSessionRoot");
  let countdownTimer;
  let sessionPollTimer;

  function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[character]));
  }

  function remainingTime(endsAt) {
    const remaining = Math.max(0, endsAt - Date.now());
    const hours = Math.floor(remaining / 3600000);
    const minutes = Math.floor((remaining % 3600000) / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  function showMessage(message) {
    root.innerHTML = `
      <section class="dashboard-panel session-gate">
        <span class="eyebrow">PLAYCLOUD SESSION</span>
        <h1>Chưa thể mở phòng máy</h1>
        <p>${escapeHtml(message)}</p>
        <a class="btn-primary" href="dashboard.html">Quay lại dashboard</a>
      </section>`;
  }

  function renderDesktop(instance) {
    root.innerHTML = `
      <section class="session-heading">
        <div>
          <span class="eyebrow">CLOUD DESKTOP · GIAO DIỆN MÔ PHỎNG</span>
          <h1>Phòng máy của bạn</h1>
          <p>${escapeHtml(instance.config_title)} · ${escapeHtml(instance.node_name)}</p>
        </div>
        <div class="session-time-card"><span>Thời gian thuê còn lại</span><strong id="sessionTime">${remainingTime(instance.ends_at)}</strong></div>
      </section>

      <aside class="session-prototype-notice" role="note">
        <strong>Desktop mô phỏng vẫn là bản xem trước.</strong>
        <span>Để điều khiển PC thật, tạo mã kết nối bên dưới và chạy host app Windows trên máy đích. Máy chủ chuyển tiếp ảnh màn hình và thao tác; tốc độ phù hợp hỗ trợ cơ bản, chưa tối ưu chơi game.</span>
      </aside>
      <section class="session-ultraviewer" aria-labelledby="remoteControlTitle">
        <div>
          <span class="eyebrow">ĐIỀU KHIỂN PC QUA WEB</span>
          <h2 id="remoteControlTitle">Kết nối PC Windows</h2>
          <p>Tạo mã ghép nối, sau đó chạy host app trên PC cần điều khiển. Người ở PC đó phải chấp thuận trên màn hình.</p>
        </div>
        <div class="session-ultraviewer-form">
          <button class="btn-primary" type="button" id="createRemoteCode">Tạo mã kết nối</button>
          <span id="remoteStatus" role="status">Chưa kết nối</span>
        </div>
        <div class="session-ultraviewer-result" id="remoteCodePanel" hidden>
          <strong>Mã ghép nối: <code id="remotePairCode"></code></strong>
          <p>Trên PC đích, tải thư mục <code>remote-host</code> của dự án rồi chạy lệnh sau trong PowerShell.</p>
          <label for="remoteServerUrl">Địa chỉ máy chủ mà PC đích truy cập được (IP hoặc domain)</label>
          <input id="remoteServerUrl" type="url" inputmode="url" autocomplete="url" value="${escapeHtml(location.origin)}" placeholder="https://ten-mien-cua-ban.vn" />
          <small>Nếu đang mở web bằng IP, lệnh mặc định giữ nguyên IP đó. Khi triển khai, có thể nhập domain công khai trỏ về cùng máy chủ, ưu tiên HTTPS.</small>
          <div class="session-ultraviewer-command-row"><code id="remoteHostCommand"></code><button class="btn-outline" type="button" id="copyRemoteHostCommand">Sao chép lệnh</button></div>
          <p>URL PlayCloud trong lệnh phải truy cập được từ PC đích. Nếu URL là <code>localhost</code>, hãy mở PlayCloud qua IP LAN của máy chủ hoặc dùng domain HTTPS.</p>
          <button class="link-danger" type="button" id="stopRemoteSession">Hủy mã / ngắt kết nối</button>
        </div>
        <p class="session-ultraviewer-note">Host app gửi hình ảnh và thao tác qua máy chủ PlayCloud. Chỉ ghép nối với PC bạn được phép truy cập; đừng chia sẻ mã cho người lạ.</p>
      </section>
      <section class="session-workspace remote-real-workspace" id="remoteRealWorkspace" hidden aria-label="Màn hình PC từ xa">
        <div class="session-toolbar"><div class="session-toolbar-group"><span class="session-connection-dot"></span><strong id="remoteHostLabel">PC từ xa</strong><span class="session-mock-badge">ĐIỀU KHIỂN</span></div><div class="session-toolbar-group"><button class="session-tool-button" id="remoteFullscreen" type="button">⛶ <span>Toàn màn hình</span></button></div></div>
        <div class="remote-screen-wrap" id="remoteScreenWrap" tabindex="0" aria-label="Màn hình điều khiển từ xa"><img id="remoteScreen" alt="Màn hình PC từ xa" draggable="false" /><span id="remoteWaiting">Đang chờ PC chấp thuận và gửi màn hình…</span></div>
        <p class="session-ultraviewer-note">Bấm màn hình để điều khiển chuột. Dùng bàn phím khi vùng màn hình đang được chọn. Người tại PC đích có thể ngắt bằng Ctrl+C.</p>
      </section>

      <section class="session-workspace" id="mockWorkspace" aria-label="Giao diện desktop mô phỏng">
        <div class="session-toolbar">
          <div class="session-toolbar-group">
            <span class="session-connection-dot"></span>
            <strong>PlayCloud Desktop</strong>
            <span class="session-mock-badge">MÔ PHỎNG</span>
          </div>
          <div class="session-toolbar-group">
            <button class="session-tool-button" type="button" id="sessionClipboard" title="Sao chép ghi chú mô phỏng">▣ <span>Clipboard</span></button>
            <button class="session-tool-button" type="button" id="sessionSpecialKey" title="Minh họa phím tắt hệ thống">⌨ <span>Phím tắt</span></button>
            <button class="session-tool-button" type="button" id="sessionSound" aria-pressed="false" title="Âm thanh thật chưa được tích hợp">♫ <span>Âm thanh: tắt</span></button>
            <button class="session-tool-button" type="button" id="sessionFullscreen" title="Bật/tắt toàn màn hình">⛶ <span>Toàn màn hình</span></button>
          </div>
        </div>

        <div class="mock-desktop" id="mockDesktop" tabindex="0" aria-label="Màn hình desktop minh họa">
          <div class="mock-desktop-shortcuts">
            <button class="mock-shortcut" type="button" data-app="computer">
              <span class="mock-shortcut-icon computer-icon">▰</span><span>This PC</span>
            </button>
            <button class="mock-shortcut" type="button" data-app="games">
              <span class="mock-shortcut-icon games-icon">💎</span><span>Gem Match</span>
            </button>
            <button class="mock-shortcut" type="button" data-app="notes">
              <span class="mock-shortcut-icon notes-icon">📝</span><span>Work notes</span>
            </button>
          </div>

          <section class="mock-window" id="mockWindow" aria-label="Cửa sổ minh họa">
            <div class="mock-window-titlebar">
              <strong id="mockWindowTitle">PlayCloud apps</strong>
              <button type="button" id="closeMockWindow" aria-label="Đóng cửa sổ mô phỏng">×</button>
            </div>
            <div class="mock-window-content" id="mockAppContent"></div>
          </section>

          <div class="mock-notification" id="mockNotification" role="status" aria-live="polite" hidden></div>
          <div class="mock-taskbar">
            <button class="mock-start-button" type="button" id="mockStart" aria-label="Mở menu mô phỏng">⊞</button>
            <span class="mock-taskbar-app">✦ <span>PlayCloud session preview</span></span>
            <span class="mock-taskbar-clock" id="mockClock"></span>
          </div>
          <div class="mock-start-menu" id="mockStartMenu" hidden>
            <strong>Ứng dụng</strong>
            <button type="button" data-app="computer">▰　This PC</button>
            <button type="button" data-app="games">💎　Gem Match · ghép 3</button>
            <button type="button" data-app="notes">📝　Không gian làm việc</button>
          </div>
        </div>
      </section>

      <div class="session-actions">
        <a class="btn-outline" href="dashboard.html">← Dashboard renter</a>
        <a class="btn-outline" href="dashboard.html#supportRequests">Yêu cầu hỗ trợ</a>
        <button class="link-danger" id="endRentalSession" type="button">Kết thúc phiên thuê</button>
      </div>`;

    const desktop = document.getElementById("mockDesktop");
    const windowPanel = document.getElementById("mockWindow");
    const notification = document.getElementById("mockNotification");
    const startMenu = document.getElementById("mockStartMenu");
    const windowTitle = document.getElementById("mockWindowTitle");
    const appContent = document.getElementById("mockAppContent");
    let notificationTimer;

    function notify(message) {
      notification.textContent = message;
      notification.hidden = false;
      clearTimeout(notificationTimer);
      notificationTimer = setTimeout(() => {
        notification.hidden = true;
      }, 2600);
    }

    let remoteSessionId = null;
    let remotePollTimer = null;
    let lastMoveAt = 0;
    const remoteStatus = document.getElementById("remoteStatus");
    const remoteWorkspace = document.getElementById("remoteRealWorkspace");
    const remoteScreen = document.getElementById("remoteScreen");
    const pairPanel = document.getElementById("remoteCodePanel");

    document.getElementById("createRemoteCode").addEventListener("click", async (event) => {
      event.currentTarget.disabled = true;
      try {
        const result = await Auth.request("/api/remote/sessions", { method: "POST" });
        remoteSessionId = result.id;
        document.getElementById("remotePairCode").textContent = result.code;
        updateRemoteHostCommand(result.code);
        pairPanel.hidden = false;
        remoteWorkspace.hidden = false;
        remoteStatus.textContent = "Đang chờ PC Windows ghép nối…";
        startRemotePolling();
      } catch (error) {
        UI.toast(error.message || "Không tạo được mã kết nối.");
      } finally {
        event.currentTarget.disabled = false;
      }
    });
    function updateRemoteHostCommand(pairCode) {
      const input = document.getElementById("remoteServerUrl");
      const command = document.getElementById("remoteHostCommand");
      if (!input || !command) return;
      try {
        const url = new URL(input.value.trim());
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error("Địa chỉ máy chủ cần là URL HTTP(S) hợp lệ.");
        command.textContent = `powershell.exe -ExecutionPolicy Bypass -File .\\Start-RemoteHost.ps1 -ServerUrl "${url.origin}" -PairCode ${pairCode}`;
        input.setCustomValidity("");
      } catch (error) {
        input.setCustomValidity(error.message || "Nhập địa chỉ IP hoặc domain hợp lệ, gồm http:// hoặc https://.");
        command.textContent = "Địa chỉ chưa hợp lệ. Hãy nhập IP hoặc domain bắt đầu bằng http:// hoặc https://.";
      }
    }
    document.getElementById("remoteServerUrl").addEventListener("input", () => {
      if (remoteSessionId) updateRemoteHostCommand(document.getElementById("remotePairCode").textContent);
    });
    document.getElementById("copyRemoteHostCommand").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(document.getElementById("remoteHostCommand").textContent);
        notify("Đã sao chép lệnh host. Chạy trên PC Windows cần điều khiển.");
      } catch (error) {
        notify("Không thể tự sao chép. Hãy chọn và sao chép lệnh bên trên.");
      }
    });
    async function sendRemoteCommand(command) {
      if (!remoteSessionId) return;
      try {
        await Auth.request(`/api/remote/sessions/${remoteSessionId}/commands`, { method: "POST", body: JSON.stringify({ command }) });
      } catch (error) { remoteStatus.textContent = error.message || "Mất kết nối điều khiển."; }
    }
    function remotePoint(event) {
      const rect = remoteScreen.getBoundingClientRect();
      return { x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)), y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) };
    }
    const screenWrap = document.getElementById("remoteScreenWrap");
    screenWrap.addEventListener("pointermove", (event) => {
      const now = Date.now(); if (now - lastMoveAt < 70) return; lastMoveAt = now;
      sendRemoteCommand({ type: "move", ...remotePoint(event) });
    });
    screenWrap.addEventListener("pointerdown", (event) => {
      screenWrap.focus();
      screenWrap.setPointerCapture?.(event.pointerId);
      sendRemoteCommand({ type: "click", ...remotePoint(event), button: event.button === 2 ? "right" : "left" });
      event.preventDefault();
    });
    screenWrap.addEventListener("pointerup", (event) => {
      if (screenWrap.hasPointerCapture?.(event.pointerId)) screenWrap.releasePointerCapture(event.pointerId);
    });
    screenWrap.addEventListener("contextmenu", (event) => event.preventDefault());
    screenWrap.addEventListener("keydown", (event) => {
      const names = { Enter: "ENTER", Backspace: "BACKSPACE", Tab: "TAB", Escape: "ESCAPE", " ": "SPACE", ArrowUp: "ARROWUP", ArrowDown: "ARROWDOWN", ArrowLeft: "ARROWLEFT", ArrowRight: "ARROWRIGHT", Delete: "DELETE" };
      const key = names[event.key] || (/^[a-z0-9]$/i.test(event.key) ? event.key.toUpperCase() : "");
      if (!key) return;
      event.preventDefault(); sendRemoteCommand({ type: "key", key });
    });
    document.getElementById("remoteFullscreen").addEventListener("click", async () => {
      try { if (document.fullscreenElement) await document.exitFullscreen(); else await remoteWorkspace.requestFullscreen(); }
      catch (error) { notify("Không thể bật toàn màn hình trong trình duyệt này."); }
    });
    document.getElementById("stopRemoteSession").addEventListener("click", async () => {
      if (!remoteSessionId) return;
      clearInterval(remotePollTimer);
      try { await Auth.request(`/api/remote/sessions/${remoteSessionId}/stop`, { method: "POST" }); } catch (error) { console.error(error); }
      remoteSessionId = null; remoteWorkspace.hidden = true; pairPanel.hidden = true;
      document.getElementById("mockWorkspace").hidden = false;
      remoteScreen.removeAttribute("src"); remoteStatus.textContent = "Đã ngắt kết nối.";
    });
    function startRemotePolling() {
      clearInterval(remotePollTimer);
      const poll = async () => {
        if (!remoteSessionId) return;
        try {
          const result = await Auth.request(`/api/remote/sessions/${remoteSessionId}?after=${Number(remoteScreen.dataset.frameAt || 0)}`);
          if (result.state === "connected") {
            document.getElementById("mockWorkspace").hidden = true;
            remoteStatus.textContent = `Đã kết nối ${result.hostName || "PC Windows"}.`;
            document.getElementById("remoteHostLabel").textContent = result.hostName || "PC Windows";
            if (result.frame && result.frameAt > Number(remoteScreen.dataset.frameAt || 0)) {
              remoteScreen.src = result.frame; remoteScreen.dataset.frameAt = result.frameAt;
              document.getElementById("remoteWaiting").hidden = true;
            }
          }
        } catch (error) { remoteStatus.textContent = error.message || "Phiên kết nối đã đóng."; clearInterval(remotePollTimer); }
      };
      poll(); remotePollTimer = setInterval(poll, 350);
    }
    function openMockApp(app) {
      const titles = {
        computer: "This PC · bản xem trước",
        games: "Gem Match · game ghép 3",
        notes: "Không gian làm việc · Ghi chú",
      };
      windowTitle.textContent = titles[app] || "Ứng dụng PlayCloud";
      windowPanel.hidden = false;
      windowPanel.classList.toggle("is-game-window", app === "games");
      startMenu.hidden = true;
      if (app === "notes") {
        renderWorkNotes();
        document.getElementById("workNoteTitle").focus();
      } else if (app === "games") {
        renderGemMatch();
        desktop.focus();
      } else {
        appContent.innerHTML = `
          <span class="mock-window-mark">✦</span>
          <h2>Máy của bạn</h2>
          <p>${escapeHtml(instance.config_title)} · ${escapeHtml(instance.node_name)}</p>
          <p class="mock-window-config">Ứng dụng thử nghiệm chạy trong trình duyệt này. Chưa có kết nối tới máy tính từ xa.</p>`;
      }
    }

    function workNoteKey() {
      const account = Auth.currentUser()?.email || "guest";
      return `playcloud_work_note_${encodeURIComponent(account.toLowerCase())}`;
    }

    function renderWorkNotes() {
      let savedNote;
      try {
        const raw = localStorage.getItem(workNoteKey());
        savedNote = raw ? JSON.parse(raw) : {};
        if (!savedNote || typeof savedNote !== "object" || Array.isArray(savedNote)) {
          throw new Error("Dữ liệu ghi chú không hợp lệ.");
        }
      } catch (error) {
        console.error("Could not read local work note:", error);
        savedNote = {};
        notify("Không đọc được ghi chú đã lưu trên thiết bị.");
      }
      appContent.innerHTML = `
        <div class="work-note-app">
          <span class="mock-window-mark">📝</span>
          <h2>Không gian làm việc</h2>
          <p>Soạn ghi chú hoặc nội dung công việc. Bản nháp được lưu trên thiết bị này.</p>
          <label for="workNoteTitle">Tiêu đề</label>
          <input id="workNoteTitle" type="text" maxlength="80" placeholder="Ví dụ: Việc cần làm hôm nay" />
          <label for="mockNotes">Nội dung</label>
          <textarea id="mockNotes" rows="7" maxlength="5000" placeholder="Bắt đầu viết..."></textarea>
          <small id="workNoteStatus" role="status">Tự lưu trên trình duyệt · không tải lên máy chủ.</small>
        </div>`;
      const titleInput = document.getElementById("workNoteTitle");
      const notes = document.getElementById("mockNotes");
      const status = document.getElementById("workNoteStatus");
      titleInput.value = typeof savedNote.title === "string" ? savedNote.title : "";
      notes.value = typeof savedNote.content === "string" ? savedNote.content : "";
      let saveTimer;
      function saveNote() {
        clearTimeout(saveTimer);
        status.textContent = "Đang lưu...";
        saveTimer = setTimeout(() => {
          try {
            localStorage.setItem(workNoteKey(), JSON.stringify({
              title: titleInput.value,
              content: notes.value,
              updatedAt: Date.now(),
            }));
            status.textContent = "Đã lưu trên thiết bị này.";
          } catch (error) {
            console.error("Could not save local work note:", error);
            status.textContent = "Không lưu được. Kiểm tra dung lượng trình duyệt.";
          }
        }, 250);
      }
      titleInput.addEventListener("input", saveNote);
      notes.addEventListener("input", saveNote);
    }

    function renderGemMatch() {
      const symbols = ["💎", "🔷", "⭐", "🍀", "🍊", "🍇"];
      const size = 8;
      let board = [];
      let selected = -1;
      let moves = 25;
      let score = 0;
      let busy = false;
      let gameOver = false;
      let matching = new Set();
      let dropping = new Set();

      function findMatches(state) {
        const matches = new Set();
        for (let row = 0; row < size; row += 1) {
          for (let column = 0; column < size; column += 1) {
            const index = row * size + column;
            const value = state[index];
            if (!value) continue;
            if (column <= size - 3 && state[index + 1] === value && state[index + 2] === value) {
              let end = column + 3;
              while (end < size && state[row * size + end] === value) end += 1;
              for (let current = column; current < end; current += 1) matches.add(row * size + current);
            }
            if (row <= size - 3 && state[index + size] === value && state[index + size * 2] === value) {
              let end = row + 3;
              while (end < size && state[end * size + column] === value) end += 1;
              for (let current = row; current < end; current += 1) matches.add(current * size + column);
            }
          }
        }
        return matches;
      }

      function createBoard() {
        function hasValidMove(state) {
          for (let index = 0; index < state.length; index += 1) {
            const neighbors = [];
            if (index % size < size - 1) neighbors.push(index + 1);
            if (index < size * (size - 1)) neighbors.push(index + size);
            for (const neighbor of neighbors) {
              [state[index], state[neighbor]] = [state[neighbor], state[index]];
              const valid = findMatches(state).size > 0;
              [state[index], state[neighbor]] = [state[neighbor], state[index]];
              if (valid) return true;
            }
          }
          return false;
        }

        for (let attempt = 0; attempt < 100; attempt += 1) {
          const state = [];
          for (let row = 0; row < size; row += 1) {
            for (let column = 0; column < size; column += 1) {
              let choices = symbols;
              if (column >= 2 && state[row * size + column - 1] === state[row * size + column - 2]) {
                choices = choices.filter((symbol) => symbol !== state[row * size + column - 1]);
              }
              if (row >= 2 && state[(row - 1) * size + column] === state[(row - 2) * size + column]) {
                choices = choices.filter((symbol) => symbol !== state[(row - 1) * size + column]);
              }
              state.push(choices[Math.floor(Math.random() * choices.length)]);
            }
          }
          if (hasValidMove(state)) return state;
        }
        throw new Error("Không thể tạo bàn chơi hợp lệ. Hãy bấm Chơi lại.");
      }

      function renderBoard() {
        const boardElement = document.getElementById("gemBoard");
        if (!boardElement) return;
        boardElement.innerHTML = board.map((symbol, index) => `
          <button type="button" class="gem-tile gem-type-${symbols.indexOf(symbol)} ${selected === index ? "is-selected" : ""} ${matching.has(index) ? "is-matching" : ""} ${dropping.has(index) ? "is-dropping" : ""}" data-gem-index="${index}" aria-label="Ô ${Math.floor(index / size) + 1}, ${index % size + 1}: viên ${symbols.indexOf(symbol) + 1}" ${busy || gameOver ? "disabled" : ""}><span class="gem-piece">${symbol}</span></button>
        `).join("");
        document.getElementById("gemScore").textContent = String(score);
        document.getElementById("gemMoves").textContent = String(moves);
        document.getElementById("gemMoveProgress").style.width = `${moves / 25 * 100}%`;
      }

      function renderGame() {
        appContent.innerHTML = `
          <div class="gem-game">
            <div class="gem-game-intro">
              <span class="gem-game-logo">✦</span>
              <div><span class="gem-game-kicker">PLAYCLOUD ARCADE</span><h2>Gem Match</h2><p>Ghép 3 viên giống nhau để ghi điểm</p></div>
            </div>
            <div class="gem-game-stats">
              <div class="gem-stat-score"><span>ĐIỂM</span><strong id="gemScore">0</strong></div>
              <div class="gem-stat-moves"><span>LƯỢT CÒN</span><strong id="gemMoves">25</strong></div>
            </div>
            <div class="gem-move-track" aria-hidden="true"><span id="gemMoveProgress"></span></div>
            <div class="gem-board" id="gemBoard" role="grid" aria-label="Bàn chơi ghép 3"></div>
            <div class="gem-game-footer">
              <p class="gem-game-status" id="gemGameStatus" role="status"><span class="gem-status-dot"></span> Chọn một viên rồi đổi chỗ với viên bên cạnh.</p>
              <button type="button" class="gem-restart-button" id="gemRestart"><span aria-hidden="true">↻</span> Chơi lại</button>
            </div>
            <small class="gem-game-note">Game thử nghiệm · chạy ngay trên trình duyệt</small>
          </div>`;
        renderBoard();
        document.getElementById("gemBoard").addEventListener("click", async (event) => {
          const tile = event.target.closest("[data-gem-index]");
          if (!tile || busy || gameOver) return;
          const index = Number(tile.dataset.gemIndex);
          if (selected === -1) {
            selected = index;
            renderBoard();
            return;
          }
          if (selected === index) {
            selected = -1;
            renderBoard();
            return;
          }
          const adjacent = Math.abs(Math.floor(selected / size) - Math.floor(index / size))
            + Math.abs((selected % size) - (index % size)) === 1;
          if (!adjacent) {
            selected = index;
            renderBoard();
            return;
          }
          const previousSelection = selected;
          [board[previousSelection], board[index]] = [board[index], board[previousSelection]];
          const initialMatches = findMatches(board);
          selected = -1;
          if (!initialMatches.size) {
            [board[previousSelection], board[index]] = [board[index], board[previousSelection]];
            renderBoard();
            document.getElementById("gemBoard").classList.add("is-invalid");
            setTimeout(() => document.getElementById("gemBoard")?.classList.remove("is-invalid"), 300);
            document.getElementById("gemGameStatus").textContent = "Nước đi này chưa tạo được bộ 3. Thử đổi vị trí khác nhé.";
            return;
          }
          moves -= 1;
          busy = true;
          let matches = initialMatches;
          let cascade = 0;
          while (matches.size) {
            cascade += 1;
            score += matches.size * 10 + (cascade > 1 ? (cascade - 1) * 20 : 0);
            matching = matches;
            dropping = new Set();
            renderBoard();
            document.getElementById("gemScore").classList.remove("is-score-pop");
            void document.getElementById("gemScore").offsetWidth;
            document.getElementById("gemScore").classList.add("is-score-pop");
            await new Promise((resolve) => setTimeout(resolve, 260));
            for (const match of matches) board[match] = null;
            matching = new Set();
            for (let column = 0; column < size; column += 1) {
              const remaining = [];
              for (let row = size - 1; row >= 0; row -= 1) {
                const value = board[row * size + column];
                if (value) remaining.push(value);
              }
              const newCount = size - remaining.length;
              while (remaining.length < size) remaining.push(symbols[Math.floor(Math.random() * symbols.length)]);
              for (let row = size - 1; row >= 0; row -= 1) {
                board[row * size + column] = remaining[size - 1 - row];
                if (row < newCount) dropping.add(row * size + column);
              }
            }
            renderBoard();
            await new Promise((resolve) => setTimeout(resolve, 220));
            dropping = new Set();
            matches = findMatches(board);
          }
          busy = false;
          gameOver = moves === 0;
          renderBoard();
          document.getElementById("gemGameStatus").textContent = gameOver
            ? `Ván chơi kết thúc · bạn đạt ${score} điểm.`
            : cascade > 1
              ? `Combo x${cascade}! Tuyệt vời, thêm điểm thưởng!`
              : `Tuyệt vời! +${initialMatches.size * 10} điểm`;
        });
        document.getElementById("gemRestart").addEventListener("click", () => {
          board = createBoard();
          selected = -1;
          moves = 25;
          score = 0;
          busy = false;
          gameOver = false;
          matching = new Set();
          dropping = new Set();
          renderBoard();
          document.getElementById("gemGameStatus").innerHTML = '<span class="gem-status-dot"></span> Ván mới bắt đầu · chúc bạn vui vẻ!';
        });
      }

      board = createBoard();
      renderGame();
    }

    root.querySelectorAll("[data-app]").forEach((button) => {
      button.addEventListener("click", () => openMockApp(button.dataset.app));
    });

    document.getElementById("mockStart").addEventListener("click", () => {
      startMenu.hidden = !startMenu.hidden;
    });
    document.getElementById("closeMockWindow").addEventListener("click", () => {
      windowPanel.hidden = true;
    });
    document.getElementById("sessionClipboard").addEventListener("click", async () => {
      const notes = document.getElementById("mockNotes");
      const note = notes ? notes.value : "";
      if (!note) {
        notify("Mở Không gian làm việc và nhập nội dung trước.");
        return;
      }
      try {
        await navigator.clipboard.writeText(note);
        notify("Đã sao chép ghi chú mô phỏng vào clipboard thiết bị này.");
      } catch (error) {
        console.error("Could not copy the local preview note:", error);
        notify("Trình duyệt không cho phép truy cập clipboard.");
      }
    });
    document.getElementById("sessionSpecialKey").addEventListener("click", () => {
      notify("Gửi phím tới máy từ xa chưa được tích hợp.");
    });
    document.getElementById("sessionSound").addEventListener("click", (event) => {
      notify("Âm thanh máy từ xa chưa được tích hợp.");
      event.currentTarget.setAttribute("aria-pressed", "false");
      event.currentTarget.querySelector("span").textContent = "Âm thanh: tắt";
    });
    document.getElementById("sessionFullscreen").addEventListener("click", async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.querySelector(".session-workspace").requestFullscreen();
      } catch (error) {
        console.error("Could not toggle the browser fullscreen view:", error);
        notify("Không thể bật chế độ toàn màn hình trong trình duyệt này.");
      }
    });
    document.getElementById("endRentalSession").addEventListener("click", async (event) => {
      if (!window.confirm("Kết thúc phiên thuê ngay bây giờ? Thời gian thuê hiện tại sẽ dừng.")) return;
      event.currentTarget.disabled = true;
      try {
        const stopped = await Auth.request("/api/rentals/current/stop", { method: "POST" });
        if (stopped.refundAmount > 0) {
          UI.toast(`Đã dừng phiên. Khoản hoàn ${Store.formatPrice(stopped.refundAmount)} đang chờ nhân viên xử lý.`);
        }
        location.href = "dashboard.html";
      } catch (error) {
        event.currentTarget.disabled = false;
        UI.toast(error.message || "Không thể kết thúc phiên thuê.");
        console.error("Could not stop rental from session page:", error);
      }
    });

    function updateClock() {
      const now = new Date();
      document.getElementById("mockClock").textContent = now.toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
      });
      const time = document.getElementById("sessionTime");
      if (time) time.textContent = remainingTime(instance.ends_at);
    }
    updateClock();
    countdownTimer = setInterval(updateClock, 1000);
  }

  async function checkSession(shouldRender = true) {
    try {
      const result = await Auth.request("/api/rentals/current");
      const instance = result.instance;
      if (!instance || instance.status !== "approved" || instance.ends_at <= Date.now()) {
        clearInterval(countdownTimer);
        clearInterval(sessionPollTimer);
        showMessage("Cần có phiên thuê đã được xác nhận và còn thời gian mới mở được phòng máy.");
        return false;
      }
      if (shouldRender) renderDesktop(instance);
      return true;
    } catch (error) {
      clearInterval(countdownTimer);
      clearInterval(sessionPollTimer);
      if (error.message === "Vui lòng đăng nhập.") {
        location.href = "auth.html?mode=login&next=dashboard.html";
        return false;
      }
      showMessage(error.message || "Không thể kiểm tra phiên thuê.");
      console.error("Could not verify cloud session:", error);
      return false;
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    UI.mount("session");
    if (!Auth.currentUser() || !Auth.isRenter()) {
      showMessage("Phòng máy chỉ dành cho renter đã đăng nhập.");
      return;
    }
    const active = await checkSession();
    if (active) sessionPollTimer = setInterval(() => checkSession(false), 15000);
  });

  window.addEventListener("beforeunload", () => {
    clearInterval(countdownTimer);
    clearInterval(sessionPollTimer);
  });
})();
