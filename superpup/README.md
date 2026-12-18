# Superpup: a tiny run-and-jump game

This folder contains a small browser game about a puppy trying to get home. It is made with ordinary HTML, CSS, and JavaScript; there are no libraries to install and no pictures to download.

## Play the game

Open `index.html` in a recent web browser, or visit the `superpup/` page on your website after the repository's GitHub Pages site has published the changes.

- Press **←** and **→**, or **A** and **D**, to run left and right.
- Press **Space** or **↑** to jump. The puppy can jump when its paws are on a platform.
- Reach the little house at the far right to finish.
- Choose **Start over** to play again.

If the keys do not move the puppy, click inside the game and try again.

## What is in this folder?

- `index.html` creates the page: the title, game canvas, instructions, and restart button. It also connects the other two game files.
- `style.css` controls how the page and game are laid out and colored. It makes the game fit smaller screens.
- `game.js` runs the game: it reads the keys, moves and draws the puppy, checks platforms, scrolls the scenery, and notices when the puppy reaches home.

The game is drawn by JavaScript on an HTML **canvas**. Think of the canvas as a sheet of paper that the game redraws many times per second.

## How the game works

1. The browser loads `index.html`, then loads `style.css` and `game.js` from this same folder.
2. The game loop in `game.js` repeats: update the puppy's position, then draw the sky, platforms, puppy, and home again.
3. Holding a direction key changes the puppy's horizontal speed. Gravity pulls the puppy down after a jump.
4. When the puppy lands on the top of a platform, its fall stops until it jumps again.
5. The camera follows the puppy as it runs to the right. Reaching the house displays the win message.

## Easy things to change

Open `game.js` in a text editor. Near the top, you can adjust the main numbers:

- `runSpeed` controls how quickly the puppy runs. Try a smaller number to slow it down.
- `gravity` controls how quickly it falls. A smaller number makes falling gentler.
- `jumpSpeed` controls how high it jumps. A larger number makes the jump higher.
- `worldWidth` controls how long the level is. The `platforms` list below it describes where the ground and raised platforms are.

For example, change `const runSpeed = 285;` to `const runSpeed = 220;`, save the file, and reload the page to try a slower run. Keep the semicolon at the end of the line.

The puppy, hills, clouds, and house are made from simple canvas shapes in `game.js`, so you can change their colors and sizes there later. The page's fonts, spacing, and button styling are in `style.css`.

## A gentle first coding experiment

Change just one number, save, and reload the game. If the page stops working after an edit, check that the quotes, commas, and parentheses on that line still match. You can always compare your edit with the original value listed above.
