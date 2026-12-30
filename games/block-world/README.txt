BLOCK WORLD - how to run

Quickest: open BlockWorld.html (sent separately, or in this zip) in Chrome on Android.
It needs internet once to load Three.js from cdn.jsdelivr.net.

Source version (index.html + js/) uses ES modules, so it must be served over HTTP:
  1. Unzip.
  2. In the folder run:  python -m http.server 8000
  3. Computer: open http://localhost:8000
     Phone on the same Wi-Fi: open http://<computer-IP>:8000
You can also upload the folder to GitHub Pages or Netlify.

Controls: left joystick = move (push far to run), drag screen = camera,
Jump, Action (plant/water/harvest/collect/place), Interact (talk/check/remove).
Desktop: WASD, Space, F = action, E = interact.

Progress is saved in the browser (LocalStorage). Moving to another address or file
starts a separate save.

Files: js/config.js has prices, grow times and layout.

Stage 1 building (Build button): Level arrows choose the storey (6 max), Paint cycles
colours, Rotate, Move picks up the piece you face and Place puts it down, Remove
returns materials. Stairs climb in the direction you rotate them. More land: Shop > Land.

Stage 2: day/night (Settings > Day length), sleep in a bed from 18:00, farm fields
(Shop > Farm, or Interact on a locked field), sprinklers (Interact on a plot), trees
(Action to chop; Shop > Trees to plant), fish ponds (Shop > Fish, then Pond beside it).
Crops, trees and fish use real time; sleeping does not skip their timers.
