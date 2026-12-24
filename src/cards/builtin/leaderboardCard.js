import { setCardAutoScroll } from "./autoScroll.js";
import { renderEmptyState } from "../../ui/emptyState.js";

// src/cards/builtin/leaderboardCard.js
export function createLeaderboardCard() {
    return {
        id: 'leaderboard-card',
        label: 'Leaderboard',
        icon: 'trophy',
        builtin: true,
        statusSource: 'tba',
        settings: {
            autoScroll: {
                type: 'checkbox',
                label: 'Auto-scroll leaderboard',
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
            const rankings = state.currentRankings || [];
            const teamNumber = sdk.getConfig('teamNumber');
            const cardSettings = sdk.getCardSettings('leaderboard-card', {
                autoScroll: false,
                autoScrollSpeed: 30,
            });

            // Clear element and add a wrapper with background
            element.innerHTML = '';

            if (!rankings || !rankings.length) {
                setCardAutoScroll(element, false);
                renderEmptyState(element, 'rankings', state);
                return;
            }

            // Create wrapper with background
            const wrapper = document.createElement('div');
            wrapper.className = 'leaderboard-wrap';

            const table = document.createElement('table');
            table.className = 'leaderboard-table';
            table.innerHTML = `
                <thead>
                    <tr>
                        <th>Rank</th>
                        <th>Team</th>
                        <th>W-L-T</th>
                    </tr>
                </thead>
                <tbody>
                    ${rankings.map(entry => {
                        const tNum = entry.team_key.replace('frc', '');
                        const isMyTeam = tNum === String(teamNumber);
                        const record = `${entry.record.wins}-${entry.record.losses}-${entry.record.ties}`;
                        return `<tr class="${isMyTeam ? 'my-team' : ''}" data-motion-key="${tNum}" data-motion-value="${entry.rank}|${record}">
                            <td>${entry.rank}</td>
                            <td>${tNum}</td>
                            <td>${record}</td>
                        </tr>`;
                    }).join('')}
                </tbody>
            `;
            
            wrapper.appendChild(table);
            element.appendChild(wrapper);
            setCardAutoScroll(
                element,
                cardSettings.autoScroll,
                cardSettings.autoScrollSpeed,
                { scroller: '.leaderboard-wrap' },
            );
        }
    };
}