// src/cards/builtin/matchCard.js
import { emptyInfoFor, renderEmptyState } from '../../ui/emptyState.js';
import { setCardAutoScroll } from './autoScroll.js';
import { icon } from '../../lib/icons.js';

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
        const settings = sdk.getCardSettings?.('match-card', {
            autoScroll: false,
            autoScrollSpeed: 30,
        });
        setCardAutoScroll(element, settings?.autoScroll, settings?.autoScrollSpeed);
    } finally {
        if (editControls) element.appendChild(editControls);
    }
}

function renderMatchCardBody(element, state, sdk) {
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
                            <p>Est: ${new Date(matchStartTime * 1000).toLocaleTimeString()}</p>
                            <p class="${countdownClass}">Time Until: ${minutes}m ${seconds}s</p>
                        </div>
                        <div class="upcoming-teams">
                            ${renderTeamAlliances(match, teamNumber)}
                        </div>
                    `;
                    container.appendChild(card);
                    
                    for (let j = i + 1; j < teamMatches.length; j++) {
                        const upcoming = teamMatches[j];
                        container.appendChild(createUpcomingCard(upcoming, currentTime, teamNumber));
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
                        container.appendChild(createUpcomingCard(match, currentTime, teamNumber));
                    });
                }
            }

            element.appendChild(container);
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
function createUpcomingCard(match, currentTime, teamNumber) {
    const card = document.createElement('div');
    card.className = 'upcomingmatch-card';
    
    const timeUntil = Math.max(0, match.predicted_time - currentTime);
    const minutes = Math.floor(timeUntil / 60);
    const seconds = Math.floor(timeUntil % 60);
    
    card.innerHTML = `
        <div class="upcoming-basicinfo">
            <h1 class="match-title">Upcoming Match</h1>
            <p>Match: ${match.comp_level.toUpperCase()} ${match.match_number}</p>
            <p>Est: ${new Date(match.predicted_time * 1000).toLocaleTimeString()}</p>
            <p class="countdown-warning">Time Until: ${minutes}m ${seconds}s</p>
        </div>
        <div class="upcoming-teams">
            ${renderTeamAlliances(match, teamNumber)}
        </div>
    `;
    
    return card;
}