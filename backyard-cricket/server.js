const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = 3000;

// Serve static files from the public directory
app.use(express.static(path.join(__dirname, 'public')));

// Fallback routes to make URLs clean
app.get('/tv', (req, res) => res.sendFile(path.join(__dirname, 'public/tv.html')));
app.get('/mobile', (req, res) => res.sendFile(path.join(__dirname, 'public/mobile.html')));

// Initial Match State
let matchState = {
    innings: 1,       // 1 or 2
    runs: 0,
    balls: 0,
    wickets: 0,       // Max 1 per innings based on your rules
    target: null,
    history: [],      // To allow "Undo" functionality
    status: "Innings 1 - Batting" // Game status message
};

function calculateOvers(balls) {
    const overs = Math.floor(balls / 6);
    const ballRemainder = balls % 6;
    return `${overs}.${ballRemainder}`;
}

io.on('connection', (socket) => {
    // Send current state to newly connected screen
    socket.emit('stateUpdate', matchState);

    // Handle Ball Events from Mobile
    socket.on('ballResult', (data) => {
        // Save history for Undo button
        matchState.history.push(JSON.parse(JSON.stringify(matchState)));

        if (data.type === 'run') {
            matchState.runs += data.value;
            matchState.balls += 1;
            
            // Trigger animation event for boundaries
            if (data.value === 4 || data.value === 6) {
                io.emit('triggerAnimation', data.value);
            }
        } else if (data.type === 'wd' || data.type === 'nb') {
            matchState.runs += 1; // Extra run, no ball counted
        } else if (data.type === 'wicket') {
            matchState.balls += 1;
            matchState.wickets += 1;
            
            if (matchState.innings === 1) {
                matchState.status = "Innings 1 Over. Switch Sides!";
            } else {
                matchState.status = "Bowler Wins! Match Over.";
            }
        }

        // Check Target Conditions in Innings 2
        if (matchState.innings === 2 && matchState.target !== null) {
            if (matchState.runs >= matchState.target) {
                matchState.status = "Batter Wins! Target Chased 🎉";
            } else if (matchState.wickets > 0) {
                matchState.status = "Bowler Wins! Target Defended 👑";
            }
        }

        io.emit('stateUpdate', matchState);
    });

    // Handle Innings Switch
    socket.on('switchInnings', () => {
        if (matchState.innings === 1) {
            matchState.target = matchState.runs + 1;
            matchState.innings = 2;
            matchState.runs = 0;
            matchState.balls = 0;
            matchState.wickets = 0;
            matchState.history = [];
            matchState.status = `Chasing Target: ${matchState.target}`;
            io.emit('stateUpdate', matchState);
        }
    });

    // Handle Undo
    socket.on('undo', () => {
        if (matchState.history.length > 0) {
            matchState = matchState.history.pop();
            io.emit('stateUpdate', matchState);
        }
    });

    // Handle Reset
    socket.on('resetMatch', () => {
        matchState = {
            innings: 1,
            runs: 0,
            balls: 0,
            wickets: 0,
            target: null,
            history: [],
            status: "Innings 1 - Batting"
        };
        io.emit('stateUpdate', matchState);
    });
});

server.listen(PORT, () => {
    console.log(`🚀 Cricket Server running on http://localhost:${PORT}`);
    console.log(`📺 TV Dashboard: http://localhost:${PORT}/tv`);
    console.log(`📱 Mobile Scorer: http://localhost:${PORT}/mobile`);
});