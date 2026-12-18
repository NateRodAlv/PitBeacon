// src/cards/builtin/matchCard.js
import { emptyInfoFor, renderEmptyState } from '../../ui/emptyState.js';
import { setCardAutoScroll } from './autoScroll.js';
import { icon } from '../../lib/icons.js';
import { allianceOf } from '../../core/nextMatch.js';
import { describePrediction } from '../../core/predictions.js';

const DEFAULT_SETTINGS = {
    autoScroll: false,
    autoScrollSpeed: 30,
    showMatchTime: true,
    showPredictions: false,
};

export function createMatchCard() {
    return {
        id: 'match-card',
        label: 'Matches',
        icon: 'tournament',
        builtin: true,
        statusSource: 'tba',
        settings: {
            autoScroll: {
                type: 'checkbox',
                label: 'Auto-scroll matches',
                default: false,
            },
            autoScrollSpeed: {
                type: 'number',
                label: 'Scroll speed',
                default: 30,
                min: 5,
                max: 120,
                step: 1,
            },
            showMatchTime: {
                type: 'checkbox',
                label: 'Show match time',
                default: true,
            },
            showPredictions: {
                type: 'checkbox',
                label: 'Show predicted match outcome',
                default: false,
            },
        },
        render: (element, state, sdk) => {

            if (!element._matchCardInitialized) {
                sdk.updateCard(
                    element,
                    1000,
                    (el, latestState, sdkInstance) => {
                        renderMatchCardContent(el, latestState, sdkInstance);
                    },
                    // Scope the diff to just what this card actually cares about.
                    // Without this, updateCard() defaults to diffing the ENTIRE
                    // app state (event data, rankings, other cards' data, etc.),
                    // which also always looks "changed" anyway because fullDate
                    // ticks every second. This keeps the per-second check cheap
                    // and only reruns render for reasons that matter to this card.
                    (latestState, sdkInstance) => ({
                        matches: latestState.currentMatches,
                        predictions: latestState.currentPredictions,
                        settings: cardSettingsFor(sdkInstance),
                        empty: emptyInfoFor('matches', latestState).reason,
                        teamNumber: sdkInstance.getConfig('teamNumber'),
                        // Rounding to the second (already the tick rate) keeps the
                        // countdown live without pulling in the rest of the state.
                        t: Math.floor((latestState.fullDate?.getTime() ?? Date.now()) / 1000),
                    })
                );
                element._matchCardInitialized = true;
            }

            renderMatchCardContent(element, state, sdk);
        }
    };
}

function renderMatchCardContent(element, state, sdk) {
    const editControls = element.querySelector(':scope > .card-edit-controls');
    editControls?.remove();
    try {
        renderMatchCardBody(element, state, sdk);
        const settings = cardSettingsFor(sdk);
        setCardAutoScroll(element, settings?.autoScroll, settings?.autoScrollSpeed);
    } finally {
        if (editControls) element.appendChild(editControls);
    }
}

function cardSettingsFor(sdk) {
    return sdk.getCardSettings?.('match-card', DEFAULT_SETTINGS) ?? { ...DEFAULT_SETTINGS };
}

function renderMatchCardBody(element, state, sdk) {
    const options = {
        showMatchTime: cardSettingsFor(sdk).showMatchTime !== false,
        showPredictions: cardSettingsFor(sdk).showPredictions === true,
        predictions: state.currentPredictions || null,
    };
    const matches = state.currentMatches || [];
    const teamNumber = sdk.getConfig('teamNumber');
    const currentTime = Math.floor(state.fullDate?.getTime() / 1000 || Date.now() / 1000);

    element.innerHTML = '';
    
    if (!matches.length) {
        renderEmptyState(element, 'matches', state);
        return;
    }

            const sorted = [...matches].sort((a, b) => a.predicted_time - b.predicted_time);
            
            const teamMatches = sorted.filter(match => 
                match.alliances.red.team_keys.includes(`frc${teamNumber}`) ||
                match.alliances.blue.team_keys.includes(`frc${teamNumber}`)
            );

            if (!teamMatches.length) {
                renderEmptyState(element, 'teamMatches', state);
                return;
            }

            const container = document.createElement('div');
            container.className = 'match-list';

            let foundActive = false;
            const bufferBefore = 300; // 5 minutes before
            const matchDuration = 150; // 2:30 match duration

            for (let i = 0; i < teamMatches.length; i++) {
                const match = teamMatches[i];
                const matchStartTime = match.predicted_time;
                const timeUntil = matchStartTime - currentTime;
                
                const isActive = currentTime >= matchStartTime - bufferBefore && 
                                 currentTime <= matchStartTime + matchDuration;

                if (isActive && !foundActive) {
                    foundActive = true;
                    const card = document.createElement('div');
                    card.className = 'match-card';
                    
                    const minutes = Math.max(0, Math.floor(timeUntil / 60));
                    const seconds = Math.max(0, Math.floor(timeUntil % 60));
                    const countdownClass = timeUntil < 30 ? 'countdown-urgent' : 'countdown-warning';
                    
                    card.innerHTML = `
                        <div class="upcoming-basicinfo">
                            <h1 class="match-title">${icon("clock", 22)} Match Starting Soon!</h1>
                            <p>Match: ${match.comp_level.toUpperCase()} ${match.match_number}</p>
                            ${renderMatchTime(matchStartTime, options)}
                            <p class="${countdownClass}">Time Until: ${minutes}m ${seconds}s</p>
                            ${renderPrediction(match, teamNumber, options)}
                        </div>
                        <div class="upcoming-teams">
                            ${renderTeamAlliances(match, teamNumber)}
                        </div>
                    `;
                    container.appendChild(card);
                    
                    for (let j = i + 1; j < teamMatches.length; j++) {
                        const upcoming = teamMatches[j];
                        container.appendChild(createUpcomingCard(upcoming, currentTime, teamNumber, options));
                    }
                    break;
                }
            }

            if (!foundActive) {
                const futureMatches = teamMatches.filter(m => m.predicted_time > currentTime);
                if (futureMatches.length === 0) {
                    renderEmptyState(container, 'noUpcoming', state);
                } else {
                    futureMatches.forEach(match => {
                        container.appendChild(createUpcomingCard(match, currentTime, teamNumber, options));
                    });
                }
            }

            element.appendChild(container);
}

// Helper: the estimated start time line, when the card is set to show it
function renderMatchTime(startTime, options) {
    if (!options.showMatchTime) return '';
    const time = new Date(startTime * 1000).toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
    });
    return `<p class="match-time">Est: ${time}</p>`;
}

// Helper: the predicted outcome line, when the card is set to show it
function renderPrediction(match, teamNumber, options) {
    if (!options.showPredictions) return '';
    const alliance = allianceOf(match, teamNumber);
    const prediction = describePrediction(options.predictions?.[match.key], alliance);
    if (!prediction) {
        return '<p class="match-prediction match-prediction-none">Prediction unavailable</p>';
    }
    const labels = { win: 'Predicted win', loss: 'Predicted loss', 'toss-up': 'Toss-up' };
    const chance = prediction.chance === null ? '' : ` (${prediction.chance}%)`;
    const score = prediction.ours === null || prediction.theirs === null
        ? ''
        : `<span class="match-prediction-score">${prediction.ours}–${prediction.theirs}</span>`;
    return `<p class="match-prediction match-prediction-${prediction.outcome}">` +
        `<span class="match-prediction-label">${labels[prediction.outcome]}${chance}</span>${score}</p>`;
}

// Helper: Render team alliances with user team highlighted
function renderTeamAlliances(match, teamNumber) {
    const redTeams = match.alliances.red.team_keys.map(t => t.replace('frc', ''));
    const blueTeams = match.alliances.blue.team_keys.map(t => t.replace('frc', ''));
    const userInRed = redTeams.includes(String(teamNumber));
    const userInBlue = blueTeams.includes(String(teamNumber));

    let redHtml = '';
    if (userInRed) {
        redHtml += `<p class="red highlight">${teamNumber}</p>`;
        const remainingRed = redTeams.filter(t => t !== String(teamNumber));
        if (remainingRed.length) {
            redHtml += `<div class="alliance-row">${remainingRed.map(t => `<p class="red">${t}</p>`).join('')}</div>`;
        }
    } else {
        redHtml = `<div class="alliance-row">${redTeams.map(t => `<p class="red">${t}</p>`).join('')}</div>`;
    }

    let blueHtml = '';
    if (userInBlue) {
        blueHtml += `<p class="blue highlight">${teamNumber}</p>`;
        const remainingBlue = blueTeams.filter(t => t !== String(teamNumber));
        if (remainingBlue.length) {
            blueHtml += `<div class="alliance-row">${remainingBlue.map(t => `<p class="blue">${t}</p>`).join('')}</div>`;
        }
    } else {
        blueHtml = `<div class="alliance-row">${blueTeams.map(t => `<p class="blue">${t}</p>`).join('')}</div>`;
    }

    return `
        <div class="alliance-groups">
            <div class="alliance-group alliance-red">
                <span class="alliance-name">Red alliance</span>
                ${redHtml}
            </div>
            <div class="alliance-group alliance-blue">
                <span class="alliance-name">Blue alliance</span>
                ${blueHtml}
            </div>
        </div>
    `;
}

// Helper: Create an upcoming match card
function createUpcomingCard(match, currentTime, teamNumber, options) {
    const card = document.createElement('div');
    card.className = 'upcomingmatch-card';
    
    const timeUntil = Math.max(0, match.predicted_time - currentTime);
    const minutes = Math.floor(timeUntil / 60);
    const seconds = Math.floor(timeUntil % 60);
    
    card.innerHTML = `
        <div class="upcoming-basicinfo">
            <h1 class="match-title">Upcoming Match</h1>
            <p>Match: ${match.comp_level.toUpperCase()} ${match.match_number}</p>
            ${renderMatchTime(match.predicted_time, options)}
            <p class="countdown-warning">Time Until: ${minutes}m ${seconds}s</p>
            ${renderPrediction(match, teamNumber, options)}
        </div>
        <div class="upcoming-teams">
            ${renderTeamAlliances(match, teamNumber)}
        </div>
    `;
    
    return card;
}