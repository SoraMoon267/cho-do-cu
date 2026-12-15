# PlayCloud Remote Host (Windows)

This companion script shares the Windows primary display with the signed-in PlayCloud renter and accepts a limited set of mouse and keyboard input. The person at the Windows PC must type `YES` into the local PowerShell prompt before it connects. Closing PowerShell immediately disconnects it.

## Start a session

1. Keep the PlayCloud site open on the controller and choose **Tạo mã kết nối**.
2. Copy the `remote-host` folder to the Windows PC that should be controlled.
3. On that PC, open PowerShell in the folder and run the command shown by PlayCloud. The target PC must be able to reach the PlayCloud site URL. A URL containing `localhost` only works on the same computer; use the public HTTPS URL or a LAN address reachable by the target PC.
4. Check the displayed site URL and type `YES` only if you recognize the request. The host token is held in memory and is discarded when the session ends.
5. Use the screen in PlayCloud. Stop from either PlayCloud or the target PC (Ctrl+C).

The server relays JPEG screenshots and mouse/keyboard events. This initial version is intended for basic support over a stable connection; it is not optimized for gaming, has no audio, and currently supports one display and basic keys. Sessions and pairing state live in server memory, so restarting the PlayCloud server disconnects hosts. Use HTTPS when the site is reachable over the Internet.

Only connect to PCs you own or have clear permission to access. The host process is visible and requires local approval for each connection.
