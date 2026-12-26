# ARCANA AI V2

Upload your notes and play them as a 3D open-world game, with a story, missions and fights that teach every chapter.

- **Your notes are the game.** Add a PDF, Word file, slides, text or a photo. The whole file becomes chapters, and every chapter becomes a story with missions.
- **An open world.** Walk, run, climb, talk to people and fight in 3D worlds that match the subject, in the browser.
- **Clear teaching.** Each mission teaches one idea in simple words, then lets you use it. Difficulty follows the content.
- **Maths and history modes.** Worked steps for maths, period places and clothes for history.
- **Play anywhere.** Keyboard and mouse, touch or a controller. It can be installed as an app.
- **Accounts are optional.** Log in to keep your stars and place on every device and to appear in the top scores.

## Run it on your computer
```
pip install -r requirements.txt
python server/server.py 5181
```
Open http://127.0.0.1:5181/v2/

To turn on the AI, copy `.env.example` to `.env` and add one or more keys (Gemini, Groq or OpenRouter have free plans). `.env` is never committed. Without a key, the game makes simpler stories.

## Put it online
`render.yaml` describes the web service. Secrets are typed in the host's dashboard. `ARCANA_MEDIA` is the address of a copy of the `arcana/` folder on a file host such as GitHub Pages; if it does not answer, the server sends the files itself.

## Where things are
- `arcana/v2/` main menu, `arcana/world/` the 3D game, `server/` the server and AI, `server/test_*.py` the tests
- `arcana/` also holds the first ARCANA game (`index.html`, `play.html`)

## Credits
People and movement: see `arcana/world/CREDITS.txt`. Menu music: "Lofi Chill" by ZephiraMusic, from Pixabay, under the Pixabay Content License. It is part of this game and is not offered as a separate download.
