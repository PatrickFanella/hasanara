import type { MentionExportItem } from '../../types/api';
import { buildTimestampLink } from './format';

type CollectionMoment = Omit<MentionExportItem, 'deep_link'> & {
  title: string;
  date: string;
  youtube_id: string;
};

type ExploreCollection = {
  slug: string;
  title: string;
  description: string;
  queries: string[];
  excludeVideos?: string[];
  related: string[];
  moments: CollectionMoment[];
};

export const collections: ExploreCollection[] = [
  {
    slug: 'kaya-cam',
    title: 'Kaya cam',
    description:
      'A promise of puppy cam from Japan and a round of Cooking with Kaya two years later.',
    queries: ['Kaya puppy', 'Cooking with Kaya'],
    related: ['out-of-the-studio', 'pumpkins-and-pie'],
    moments: [
      {
        title: 'A promise of puppy cam',
        date: '2023-06-19',
        video_id: '0437bedc-d6c9-4114-be3e-6a7282a4973c',
        youtube_id: 'GmpZTerSeWQ',
        video_title: 'Japan day one with Austin, Will Neff, Murat and Kaho Shibuya',
        start_ms: 5896930,
        end_ms: 5898210,
        source: 'whisper',
        snippet: 'In the middle of the first Japan broadcast, puppy cam is already on the agenda.',
      },
      {
        title: 'Cooking with Kaya',
        date: '2025-06-15',
        video_id: '76333930-618b-4e6d-aed0-da8502994505',
        youtube_id: 'wNEFly6unbc',
        video_title: 'June 15, 2025 broadcast',
        start_ms: 14119860,
        end_ms: 14127620,
        source: 'whisper',
        snippet: 'The cooking refrain gives way to a request for Kaya to roll over.',
      },
    ],
  },
  {
    slug: 'late-game',
    title: 'When the stream turns to games',
    description:
      'Elden Ring chants at the Game Awards, Christmas horror with Valkyrae, and a late Wukong detour.',
    queries: ['Elden Ring', 'Poppy Playtime', 'Black Myth Wukong'],
    related: ['guest-night', 'out-of-the-studio'],
    moments: [
      {
        title: 'The Elden Ring chant',
        date: '2022-12-08',
        video_id: 'b2626b04-9939-47b1-9a69-b76b043ae0c4',
        youtube_id: 'tp3sT0kyGvg',
        video_title: 'The 2022 Game Awards broadcast',
        start_ms: 23960200,
        end_ms: 23967000,
        source: 'whisper',
        snippet: 'The game’s name becomes a chant during the Game Awards watch-along.',
      },
      {
        title: 'Poppy Playtime on Christmas',
        date: '2022-12-25',
        video_id: '31f752bc-f6de-4021-a558-8dd66dc2363d',
        youtube_id: 'e_rRYizTkq4',
        video_title: 'Christmas broadcast with Poppy Playtime and Valkyrae',
        start_ms: 13541210,
        end_ms: 13542650,
        source: 'whisper',
        snippet:
          'A Christmas broadcast that started with TikTok and One Piece turns toward horror.',
      },
      {
        title: 'Wukong time',
        date: '2024-08-25',
        video_id: '3c946054-b972-4725-9cd1-154c36500a17',
        youtube_id: 'Q-_pdlVovYE',
        video_title: 'August 25, 2024 broadcast with Black Myth: Wukong',
        start_ms: 19705470,
        end_ms: 19711080,
        source: 'whisper',
        snippet:
          'More than five hours into the broadcast, the game has other plans for its launch.',
      },
    ],
  },
  {
    slug: 'out-of-the-studio',
    title: 'Out of the studio',
    description:
      'A street-level introduction to Shibuya, courtside basketball with FaZe, and a train to Chengdu.',
    queries: ['Japan day', 'basketball', 'China IRL'],
    related: ['kaya-cam', 'guest-night'],
    moments: [
      {
        title: 'This is Shibuya',
        date: '2023-06-19',
        video_id: '0437bedc-d6c9-4114-be3e-6a7282a4973c',
        youtube_id: 'GmpZTerSeWQ',
        video_title: 'Japan day one with Austin, Will Neff, Murat and Kaho Shibuya',
        start_ms: 15016460,
        end_ms: 15018300,
        source: 'whisper',
        snippet: 'The first Japan broadcast checks in with viewers from Shibuya.',
      },
      {
        title: 'At the basketball court',
        date: '2025-01-18',
        video_id: '3fad11d7-745b-413a-9784-3b53fcb12882',
        youtube_id: 'YjQQuzHT3hQ',
        video_title: 'January 18, 2025 broadcast with FaZe basketball',
        start_ms: 16685630,
        end_ms: 16693450,
        source: 'whisper',
        snippet:
          'The day’s news and reactions give way to a check-in from the FaZe basketball stream.',
      },
      {
        title: 'Waiting on the Chengdu train',
        date: '2025-11-17',
        video_id: '8aa69f1a-b03c-44cf-9727-7ecb07dca3da',
        youtube_id: '1guyEnAvXOk',
        video_title: 'China day nine, taking the train to Chengdu',
        start_ms: 14208690,
        end_ms: 14221600,
        source: 'whisper',
        snippet: 'On day nine in China, the group tries to pin down when the train leaves.',
      },
    ],
  },
  {
    slug: 'guest-night',
    title: 'Roasts and hot sauce',
    description:
      'Will Neff and QTCinderella join the 2021 roast. Three years later, hot sauce is on the menu at JasonTheWeen’s subathon.',
    queries: ['roast', 'JasonTheWeen'],
    related: ['pumpkins-and-pie', 'late-game'],
    moments: [
      {
        title: 'The roast gets underway',
        date: '2021-07-01',
        video_id: '33edda6a-c89a-4179-ab30-b17586410cd6',
        youtube_id: '1yLHNI0bryc',
        video_title: 'The Roast of Hasan with Sasha Grey, Austin, Mizkif, Will Neff and guests',
        start_ms: 81240,
        end_ms: 84840,
        source: 'whisper',
        snippet: 'Less than two minutes in, the introductions make the evening’s target clear.',
      },
      {
        title: 'Reading the hot sauce label',
        date: '2024-09-09',
        video_id: 'd2911850-3142-42c8-b7fb-73e4751b6918',
        youtube_id: 'sM_GvrE7N6M',
        video_title: 'JasonTheWeen subathon with Hot Ones and Guess the Republican',
        start_ms: 1416670,
        end_ms: 1423909,
        source: 'whisper',
        snippet: 'Garlic habanero with a hint of ginger is on the menu at the subathon.',
      },
    ],
  },
  {
    slug: 'pumpkins-and-pie',
    title: 'Pumpkins and pie with QTCinderella',
    description: 'A pumpkin-carving visit in October 2022 and a pie tier list in November 2023.',
    queries: ['QTCinderella pumpkin', 'pie tier list'],
    related: ['guest-night', 'kaya-cam'],
    moments: [
      {
        title: 'The big pumpkin eats the little one',
        date: '2022-10-23',
        video_id: '2169f2d4-aeb1-4b9f-9ad7-2282d07e5d32',
        youtube_id: 'si49BluZt14',
        video_title: 'Pumpkin carving with QTCinderella, Austin and Myth',
        start_ms: 8217660,
        end_ms: 8224138,
        source: 'youtube',
        snippet: 'Two pumpkins meet in a carving idea from the October visit.',
      },
      {
        title: 'How many pies are there?',
        date: '2023-11-18',
        video_id: '7cd1cb59-430c-4228-8c69-a1d5d72a8fc6',
        youtube_id: 'jR8uGt0wCAg',
        video_title: 'Funday with QTCinderella’s pie tier list',
        start_ms: 15824600,
        end_ms: 15829080,
        source: 'youtube',
        snippet:
          'Before the tiers get sorted, the stream has to decide how many pies are in contention.',
      },
    ],
  },
];

export function collectionHref(slug?: string) {
  const params = new URLSearchParams({ view: 'collections' });
  if (slug) params.set('collection', slug);
  return `/explore?${params}`;
}

export function collectionQueueItem(moment: CollectionMoment): MentionExportItem {
  const { video_id, youtube_id, video_title, start_ms, end_ms, source, snippet } = moment;
  return {
    video_id,
    youtube_id,
    video_title,
    start_ms,
    end_ms,
    source,
    snippet,
    deep_link: buildTimestampLink(video_id, start_ms),
  };
}
