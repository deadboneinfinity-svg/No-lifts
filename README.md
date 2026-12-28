# No Lift

A 3D highway traffic game that runs in the browser.

## Put it online
1. Upload everything in this folder to the repo. `index.html` has to sit at the top level, not inside another folder.
2. In the repo, open **Settings**, then **Pages**.
3. Under **Branch** pick `main` and `/ (root)`, then press **Save**.
4. After a minute or two the game is at `https://YOUR-NAME.github.io/YOUR-REPO/`.

## Play together
Open **Friends** in the game and press **Copy invite link**, or read out the 5 letter room code. Up to 8 players fit in a room.

## What is where
- `index.html`: the page, menus and styles
- `js/drive.js`: how your car drives
- `js/cops.js`: police, SWAT truck, spike strips
- `js/cars.js`: traffic, `js/world.js` and `js/road.js`: the freeway and scenery
- `js/net.js`: syncing cars and traffic between players
- `js/online.js`: rooms and connecting players
- `data/pack*.js`: car models, pictures and sounds packed as text. Don't edit these by hand.

Online play uses [PeerJS](https://peerjs.com) (MIT license) and its free public server to introduce players to each other.
