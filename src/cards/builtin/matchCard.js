// src/cards/builtin/matchCard.js
import { emptyInfoFor, renderEmptyState } from '../../ui/emptyState.js';
import { setCardAutoScroll } from './autoScroll.js';
import { icon } from '../../lib/icons.js';
import { allianceOf } from '../../core/nextMatch.js';
import { describePrediction } from '../../core/predictions.js';

const DEFAULT_SETTINGS = {
    autoScroll: false,
    autoScrollSpeed: 30,
    pinNextMatch: false,
    showPredictions: true,
};

// "1h 5m 20s" once an hour or more is left, otherwise "5m 20s".
export function formatCountdown(totalSeconds) {
    const total = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    return hours > 0
        ? `${hours}h ${minutes}m ${seconds}s`
        : `${minutes}m ${seconds}s`;
}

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
            pinNextMatch: {
                type: 'checkbox',
                label: 'Always keep the next match in view',
                default: false,
            },
            showPredictions: {
                type: 'checkbox',
                label: 'Show predicted match outcome',
                default: true,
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
        setCardAutoScroll(element, settings?.autoScroll, settings?.autoScrollSpeed, {
            scroller: '.match-list',
        });
    } finally {
        if (editControls) element.appendChild(editControls);
    }
}

function cardSettingsFor(sdk) {
    return sdk.getCardSettings?.('match-card', DEFAULT_SETTINGS) ?? { ...DEFAULT_SETTINGS };
}

function renderMatchCardBody(element, state, sdk) {
    const settings = cardSettingsFor(sdk);
    const options = {
        showPredictions: settings.showPredictions === true,
        predictions: state.currentPredictions || null,
    };
    // The list is rebuilt every second, so keep wherever it was scrolled to.
    const previousList = element.querySelector('.match-list');
    const scrolled = previousList
        ? { top: previousList.scrollTop, left: previousList.scrollLeft }
        : null;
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
                    card.dataset.motionKey = `live:${match.key}`;
                    
                    const countdownClass = timeUntil < 30 ? 'countdown-urgent' : 'countdown-warning';
                    
                    card.innerHTML = `
                        <div class="upcoming-basicinfo">
                            <h1 class="match-title">${icon("clock", 22)} Match Starting Soon!</h1>
                            <p>Match: ${match.comp_level.toUpperCase()} ${match.match_number}</p>
                            ${renderMatchTime(matchStartTime, match.key)}
                            <p class="${countdownClass}">Time Until: <span class="countdown-value">${formatCountdown(timeUntil)}</span></p>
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

            // The very next match can stay put in a more compact form while the
            // rest of the list scrolls beside or below it.
            const pinNext = settings.pinNextMatch === true
                && container.classList.contains('match-list')
                && container.children.length > 1
                && hasRoomToPin(element);
            if (pinNext) {
                const first = container.firstElementChild;
                first.classList.add('match-compact');
                const pinned = document.createElement('div');
                pinned.className = 'match-pinned';
                pinned.appendChild(first);
                const stage = document.createElement('div');
                stage.className = 'match-stage';
                stage.append(pinned, container);
                element.appendChild(stage);
            } else {
                element.appendChild(container);
            }
            if (scrolled) {
                container.scrollTop = scrolled.top;
                container.scrollLeft = scrolled.left;
            }
}

// A wide card puts the pinned match beside the list, which works at any height.
// Otherwise it goes on top, and needs height left over for the list. An element
// that has not been laid out yet (no size) is assumed to have room.
function hasRoomToPin(element) {
    const { clientWidth: width, clientHeight: height } = element;
    if (!width || !height) return true;
    const sideBySide = width >= 380 && width / height >= 4 / 3;
    return sideBySide || height >= 360;
}

// Helper: the estimated start time line
function renderMatchTime(startTime, key) {
    const time = new Date(startTime * 1000).toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
    });
    return `<p class="match-time" data-motion-key="time:${key}" data-motion-value="${time}">Est: ${time}</p>`;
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
    const source = prediction.source
        ? `<span class="match-prediction-source">${prediction.source}</span>`
        : '';
    return `<p class="match-prediction match-prediction-${prediction.outcome}">` +
        `<span class="match-prediction-label">${labels[prediction.outcome]}${chance}</span>${score}${source}</p>`;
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
    card.dataset.motionKey = `match:${match.key}`;
    
    const timeUntil = Math.max(0, match.predicted_time - currentTime);
    
    card.innerHTML = `
        <div class="upcoming-basicinfo">
            <h1 class="match-title">Upcoming Match</h1>
            <p>Match: ${match.comp_level.toUpperCase()} ${match.match_number}</p>
            ${renderMatchTime(match.predicted_time, match.key)}
            <p class="countdown-warning">Time Until: <span class="countdown-value">${formatCountdown(timeUntil)}</span></p>
            ${renderPrediction(match, teamNumber, options)}
        </div>
        <div class="upcoming-teams">
            ${renderTeamAlliances(match, teamNumber)}
        </div>
    `;
    
    return card;
}