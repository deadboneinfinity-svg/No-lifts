# No Lift

A 3D highway traffic game that runs in the browser.

## Put it online
1. Upload everything in this folder to the repo. `index.html` has to sit at the top level, not inside another folder.
2. In the repo, open **Settings**, then **Pages**.
3. Under **Branch** pick `main` and `/ (root)`, then press **Save**.
4. After a minute or two the game is at `https://YOUR-NAME.github.io/YOUR-REPO/`.

## Play together
Open **Party** in the game and press **Copy invite link**, or read out the 5 letter code. Up to 8 players fit in a party.

- The party leader picks the game, road and rounds. Everyone else presses **Ready up**.
- Games: Points race, Teams, Sprint, Knockout, Bomb tag, Police chase and Cruise.
- While driving, Enter opens chat, 1 to 6 send quick messages and V turns your mic on or off.
- The Go to button (or G) takes you straight to a friend. It is there in Cruise and Police chase, and in the other games with "Stay together" on, but not in Sprint or Bomb tag.
- Police chase can run with no time limit. The leader ends it from the pause menu. "Stay together" gives whoever is behind extra speed and brings you back near your friends after a crash.
- Everyone needs the same version of the game, so refresh the page after an update.

## What is where
- `index.html`: the page, menus and styles
- `js/drive.js`: how your car drives
- `js/cops.js`: police, SWAT truck, spike strips
- `js/cars.js`: traffic, `js/world.js` and `js/road.js`: the freeway and scenery
- `js/party.js`: the party screen, chat and the rules of every multiplayer game
- `js/net.js`: syncing cars and traffic between players
- `js/online.js`: rooms, connecting players and voice chat
- `data/pack*.js`: car models, pictures and sounds packed as text. Don't edit these by hand.

Online play uses [PeerJS](https://peerjs.com) (MIT license) and its free public server to introduce players to each other.
