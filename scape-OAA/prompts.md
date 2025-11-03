Agent: GPT-5-mini

#Prompt #1

As an expert web developer.
Develop a complete Javascript Maze runner game that runs in a web browser.

The game should be fully contained within a single HTML file, utilizing inline JavaScript and CSS for simplicity. Here are the detailed requirements and structure for the game: 

1. **Game Overview:**
	The game name is SCAPE
	The game consists on solving the maze within 30 seconds, moving the characters with the keyboard arrows.
	The characters to use will be the alphabetic uppercase characters like A, B, C, D... until Z.
	Once a maze is solved then a new maze is generated and the next letter is going to solve it, follow alphabetical order.
	The game ends when the last Z maze is solved or failed, when the time ran out it fails and get rigth to the next level.
	
2. **Technical Requirements:**
	Use a single HTML file for index.
	Use plain javascript in a separate file and import it to the html index.
	Use the required CSS and place it in a separate file imported as well.
	Ensure coss-browser compatibility.
	Produce all the files within the scape-OAA directory
	
3. **Game Components:**
	The square maze should be drawed with ascii characters with dimensions of 50x50 spaces
	The moving character should be uppder case letters
	There should be a start and end point.
	Aside the maze draw a table listing the letters that were able to solve the maze and the failed letters.
	
4. **Functionality:**
	Arrow key control the letter move direction.
	Allow keep arrow pressing to move faster.
	The letter must be change the style from cursive to normal at each move to get animated
	A timedown with 30 seconds should be present at top and it starts when the user makes the first arrow move
	The maze must have a solution
	Draw an static level for each letter, once the game is repeated then the maze for each letter should be the same.
	
	
5. **Styling:**
	Display a black backgroud
	Time counter must be 3X bigger to easily watch out 
	Maze and components must be white
	2 seconds animation to all components must be activated when the maze is solved, before to continue
	5 seconds animation to all components must be activated when time is over, before to continue
	
6. **Optimization & Testing:**
   - Code should be well-organized and commented for readability
	
	
Please prioritize functionality, readability of code, and adherence to the game specifications outlined above. This project serves as a comprehensive exercise in JavaScript, CSS, and HTML integration, aiming to showcase proficiency in creating interactive web-based games.
Ask for any other detail that might be missing or unclear.




#Prompt #2
The plan looks great, also add into the Functionality.
	1. Play ramdomly a music using the files on resources/audio

Build

#Prompt #3
The game has the following problems: 
	The letter is frozen when moving and does not allow to move smothly 
	The music is not starting
	The restart game button is not restarting 
	
Additionaly
	Reduce the height of the maze to 25 rows
	Apply Green animated color to the Start and the End letter to locate them easily
	Use the ASCII box drawing characters for the walls instead of the # character

#Prompt #4
The game has a problem that moves down the letter automaticaly without key pressing.

Additionaly 
	Now center the maze into the window.
	Place the timer countdown at rigth top of the maze with font size same as title.
	Add two buttons at bottom of the letters table, one for reseting the current level and another to restart the full game.

	Also ensure the maze has solution becasue I found E level with the Exit totaly closed around

#Prompt #5
The reset buttons are not working.

Increment the time to 60 seconds.
Use precise box-drawing glyphs (e.g., ┌─┐│└┘) rather than full-block █ by computing neighbours for each wall cell.
Fine-tune movement speed or add smooth continuous movement using requestAnimationFrame
Add the manifest.json with the names of the tracks within resources/audio
For title and countdown timer place them in a better location since the full screen is spreading them.
Place the buttons below the maze instead of below the status table.


#Prompt #6
The buttons cannot be clicked because the window overlay, so let's change the buttons for shortcuts Ctrl+R to reset the full game and R to reset the level, remove the buttons and add a label with the short cuts. 
Add color to the animation, green for solved and red for failed and also mark with these colors at the table, Yellow for in-progress.


