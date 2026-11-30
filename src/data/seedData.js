/**
 * Realistic starting ledger for a Greater Noida hostel room, so the dashboard
 * is alive the moment the app boots (and after "Reset Demo Data").
 *
 * Resulting net balances:
 *   Rahul   ₹0    (lent ₹250, he paid it back)
 *   Priya   ₹0    (borrowed ₹180, you paid it back)
 *   Aryan  +₹450  (mess bill + pizza split)
 *   Aman   +₹60   (xerox)
 *   Kabir  -₹150  (he paid your cab)   <- lets a new split demo debt netting
 *   Rohan  +₹120  (momos split)
 *   Sneha  -₹80   (canteen snacks)
 */

import { DIRECTIONS, KNOWN_CONTACTS } from '../parser/hinglishParser.js';
import {
  DEFAULT_ROOM_CODE,
  LEDGER_VERSION,
  buildTransaction,
  makeActivity,
} from '../utils/debtNetting.js';
import { formatINR } from '../utils/format.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const SEED_ENTRIES = [
  { friend: 'Rahul', direction: DIRECTIONS.LENT, amount: 250, reason: 'maggi and chai', ago: 9 * DAY, said: 'Rahul ko 250 diye maggi aur chai ke liye' },
  { friend: 'Priya', direction: DIRECTIONS.BORROWED, amount: 180, reason: 'metro recharge', ago: 8 * DAY, said: 'Priya se 180 liye metro recharge ke liye' },
  { friend: 'Aryan', direction: DIRECTIONS.LENT, amount: 300, reason: 'mess bill', ago: 7 * DAY, said: 'Aryan ko 300 diye mess bill ke liye' },
  { friend: 'Rahul', direction: DIRECTIONS.SETTLED, amount: 250, reason: 'UPI settle', settled_by: 'friend', ago: 6 * DAY, said: 'Rahul ne 250 UPI wapas kar diya' },
  { friend: 'Kabir', direction: DIRECTIONS.BORROWED, amount: 150, reason: 'cab to Pari Chowk', ago: 5 * DAY, said: 'Kabir paid 150 for my cab to Pari Chowk' },
  { friend: 'Aryan', direction: DIRECTIONS.SPLIT_OWED_TO_ME, amount: 150, reason: 'Dominos pizza', split_total: 450, ago: 4 * DAY, said: 'Split 450 Dominos pizza with Aryan and Rohan, I paid' },
  { friend: 'Priya', direction: DIRECTIONS.SETTLED, amount: 180, reason: 'UPI settle', settled_by: 'me', ago: 3 * DAY, said: 'Priya ko 180 UPI wapas kar diya' },
  { friend: 'Rohan', direction: DIRECTIONS.SPLIT_OWED_TO_ME, amount: 120, reason: 'Swiggy momos', split_total: 360, ago: 2 * DAY, said: 'Split 360 Swiggy momos with Rohan and Sneha, I paid' },
  { friend: 'Sneha', direction: DIRECTIONS.BORROWED, amount: 80, reason: 'canteen snacks', ago: 1 * DAY, said: 'Sneha se 80 liye canteen snacks ke liye' },
  { friend: 'Aman', direction: DIRECTIONS.LENT, amount: 60, reason: 'xerox', ago: 5 * HOUR, said: 'Aman ko 60 diye xerox ke liye' },
];

function seedTitle(tx) {
  const amount = formatINR(tx.amount);
  switch (tx.direction) {
    case DIRECTIONS.LENT:
      return `You lent ${amount} to ${tx.friend}`;
    case DIRECTIONS.BORROWED:
      return `You borrowed ${amount} from ${tx.friend}`;
    case DIRECTIONS.SPLIT_OWED_TO_ME:
      return `${tx.friend} owes you ${amount} from a split`;
    case DIRECTIONS.SETTLED:
      return tx.settled_by === 'friend' ? `${tx.friend} paid you back ${amount}` : `You paid ${tx.friend} back ${amount}`;
    default:
      return `${tx.friend}: ${amount}`;
  }
}

export function createSeedLedger(roomCode = DEFAULT_ROOM_CODE) {
  const now = Date.now();
  const running = {};
  const transactions = [];
  const activity = [];

  SEED_ENTRIES.forEach((entry) => {
    const before = running[entry.friend] || 0;
    const tx = buildTransaction(
      {
        friend_name: entry.friend,
        direction: entry.direction,
        amount_inr: entry.amount,
        offset_inr: 0,
        reason: entry.reason,
        settled_by: entry.settled_by || null,
        split_total: entry.split_total || null,
      },
      before,
      { ts: now - entry.ago, transcript: entry.said },
    );
    running[entry.friend] = before + tx.delta;
    transactions.push(tx);
    activity.unshift(
      makeActivity({
        ts: tx.ts,
        type: tx.direction === DIRECTIONS.SETTLED ? 'SETTLE' : 'TXN',
        title: seedTitle(tx),
        detail: `${tx.reason}${tx.split_total ? ` · ${formatINR(tx.split_total)} bill` : ''}`,
        friend: tx.friend,
        delta: tx.delta,
        txId: tx.id,
      }),
    );
  });

  activity.push(
    makeActivity({
      ts: now - 10 * DAY,
      type: 'ROOM',
      title: `Room #${roomCode} created`,
      detail: 'Hostel ledger started with 7 friends',
    }),
  );

  return {
    version: LEDGER_VERSION,
    roomCode,
    friends: [...KNOWN_CONTACTS],
    transactions,
    activity,
    proposals: [],
  };
}

export const SAMPLE_PHRASES = [
  'Yaar, Rahul ko 600 diya dinner ke liye, Priya se 200 cab ke liye liya, aur Rahul ke mein se 100 coffee ka kaat lo',
  'Aryan ne 300 UPI wapas kar diya',
  'Split 900 Zomato biryani equally with Kabir and Rohan, I paid',
  'Aman ya Aryan ko pachas diya chai ke liye',
  'Sneha se auto ke paise liye',
];
