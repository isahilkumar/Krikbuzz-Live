export const DEMO_TEAMS = {
  teamA: {
    name: 'India',
    short: 'IND',
    color: '#2563eb',
    batters: [
      'Rohit Sharma',
      'Shubman Gill',
      'Virat Kohli',
      'Suryakumar Yadav',
      'KL Rahul',
      'Hardik Pandya',
      'Ravindra Jadeja',
      'Axar Patel',
      'Kuldeep Yadav',
      'Jasprit Bumrah',
      'Mohammed Siraj',
    ],
    bowlers: [
      'Jasprit Bumrah',
      'Mohammed Siraj',
      'Hardik Pandya',
      'Ravindra Jadeja',
      'Kuldeep Yadav',
      'Axar Patel',
    ],
  },
  teamB: {
    name: 'Australia',
    short: 'AUS',
    color: '#eab308',
    batters: [
      'Travis Head',
      'Mitchell Marsh',
      'Steve Smith',
      'Glenn Maxwell',
      'Josh Inglis',
      'Marcus Stoinis',
      'Tim David',
      'Pat Cummins',
      'Mitchell Starc',
      'Adam Zampa',
      'Josh Hazlewood',
    ],
    bowlers: [
      'Mitchell Starc',
      'Josh Hazlewood',
      'Pat Cummins',
      'Adam Zampa',
      'Glenn Maxwell',
      'Marcus Stoinis',
    ],
  },
};

export const DEMO_MATCH_META = {
  id: 'demo',
  title: 'IND vs AUS • Live T20 Thriller',
  teamA: DEMO_TEAMS.teamA.name,
  teamAShort: DEMO_TEAMS.teamA.short,
  teamB: DEMO_TEAMS.teamB.name,
  teamBShort: DEMO_TEAMS.teamB.short,
  venue: 'Wankhede Stadium, Mumbai',
  format: 'T20',
  status: 'live',
  tossSummary: 'India won the toss and elected to bat first',
};

export const SECONDARY_MATCH_META = {
  id: 'eng-sa-odi',
  title: 'ENG vs SA • Champions Series',
  teamA: 'England',
  teamAShort: 'ENG',
  teamB: 'South Africa',
  teamBShort: 'SA',
  venue: "Lord's, London",
  format: 'T20',
  status: 'upcoming',
  tossSummary: 'Toss coming up shortly',
};

export const EXTRA_TEAMS_ENG_SA = {
  teamA: {
    name: 'England',
    short: 'ENG',
    color: '#dc2626',
    batters: [
      'Phil Salt',
      'Jos Buttler',
      'Will Jacks',
      'Harry Brook',
      'Liam Livingstone',
      'Sam Curran',
      'Moeen Ali',
      'Chris Woakes',
      'Adil Rashid',
      'Jofra Archer',
      'Mark Wood',
    ],
    bowlers: ['Jofra Archer', 'Mark Wood', 'Chris Woakes', 'Sam Curran', 'Adil Rashid', 'Moeen Ali'],
  },
  teamB: {
    name: 'South Africa',
    short: 'SA',
    color: '#16a34a',
    batters: [
      'Quinton de Kock',
      'Reeza Hendricks',
      'Aiden Markram',
      'Heinrich Klaasen',
      'David Miller',
      'Tristan Stubbs',
      'Marco Jansen',
      'Keshav Maharaj',
      'Kagiso Rabada',
      'Anrich Nortje',
      'Tabraiz Shamsi',
    ],
    bowlers: ['Kagiso Rabada', 'Anrich Nortje', 'Marco Jansen', 'Keshav Maharaj', 'Tabraiz Shamsi', 'Aiden Markram'],
  },
};

export function getTeamsForMatch(matchId) {
  if (matchId === 'eng-sa-odi') return EXTRA_TEAMS_ENG_SA;
  return DEMO_TEAMS;
}

export const DISMISSAL_TYPES = ['caught', 'bowled', 'lbw', 'run out', 'stumped', 'caught & bowled'];
