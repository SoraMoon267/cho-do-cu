// network-test.js — Basic latency and download-throughput test to this demo host.

(function () {
  const button = document.getElementById("runNetworkTest");
  if (!button) return;

  const status = document.getElementById("networkTestStatus");
  const results = document.getElementById("networkTestResults");
  const PING_SAMPLES = 4;
  const DOWNLOAD_BYTES = 4 * 1024 * 1024;
  const REQUEST_TIMEOUT_MS = 15000;

  async function measurePing() {
    const samples = [];
    for (let i = 0; i < PING_SAMPLES; i += 1) {
      const startedAt = performance.now();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const response = await fetch(`/health?probe=${Date.now()}-${i}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Không thể kết nối tới máy chủ PlayCloud.");
        if (!response.headers.get("content-type")?.includes("application/json")) {
          throw new Error("Speedtest chỉ khả dụng khi chạy qua máy chủ Node.js của dự án.");
        }
        const result = await response.json();
        if (!result.ok) throw new Error("Máy chủ PlayCloud chưa sẵn sàng.");
        samples.push(performance.now() - startedAt);
      } finally {
        clearTimeout(timeout);
      }
    }
    samples.sort((a, b) => a - b);
    return Math.round((samples[1] + samples[2]) / 2);
  }

  async function measureDownload() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const startedAt = performance.now();
    try {
      const response = await fetch(`/api/speedtest?probe=${Date.now()}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok || !response.headers.get("content-type")?.includes("application/octet-stream")) {
        throw new Error("Speedtest chỉ khả dụng khi chạy qua máy chủ Node.js của dự án.");
      }
      const body = await response.arrayBuffer();
      if (body.byteLength !== DOWNLOAD_BYTES) {
        throw new Error("Máy chủ speedtest trả về dữ liệu không đầy đủ. Vui lòng thử lại.");
      }
      const elapsedSeconds = (performance.now() - startedAt) / 1000;
      if (!body.byteLength || elapsedSeconds <= 0) {
        throw new Error("Không nhận được dữ liệu để đo tốc độ tải.");
      }
      return (body.byteLength * 8) / elapsedSeconds / 1_000_000;
    } finally {
      clearTimeout(timeout);
    }
  }

  function renderResult(ping, speed) {
    const pingGood = ping < 50;
    const speedGood = speed >= 25;
    const suitable = pingGood && speedGood;
    results.hidden = false;
    results.innerHTML = `
      <div class="network-metric"><span>Ping</span><strong>${ping} ms</strong><small>${pingGood ? "Đạt gợi ý · dưới 50 ms" : "Mục tiêu: dưới 50 ms"}</small></div>
      <div class="network-metric"><span>Tốc độ tải</span><strong>${speed.toFixed(1)} Mbps</strong><small>${speedGood ? "Đạt gợi ý · từ 25 Mbps" : "Mục tiêu: từ 25 Mbps"}</small></div>
      <p class="network-verdict ${suitable ? "network-good" : "network-caution"}">${suitable ? "Mạng phù hợp để thử." : "Thử mạng ổn định hơn hoặc chọn node gần hơn."} Kết quả chỉ tham khảo.</p>`;
  }

  button.addEventListener("click", async () => {
    button.disabled = true;
    results.hidden = true;
    status.textContent = "Đang đo...";
    try {
      const ping = await measurePing();
      const speed = await measureDownload();
      renderResult(ping, speed);
      localStorage.setItem("playcloud_network_result", JSON.stringify({
        ping: Math.round(ping),
        speed: Number(speed.toFixed(1)),
        measuredAt: Date.now(),
      }));
      status.textContent = "Đo xong.";
    } catch (error) {
      status.textContent = error?.name === "AbortError"
        ? "Phép đo quá thời gian chờ. Hãy thử lại với kết nối ổn định hơn."
        : error.message;
      results.hidden = true;
    } finally {
      button.disabled = false;
    }
  });
})();
