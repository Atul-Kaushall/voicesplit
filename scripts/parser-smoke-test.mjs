// Run with: npm run test:parser
// Exercises the offline Hinglish parser and the netting engine without a browser.

import assert from 'node:assert/strict';
import { parseUtterance, resolveActionField } from '../src/parser/hinglishParser.js';
import {
  applyActions,
  approveProposal,
  computeBalances,
  createProposal,
  popSnapshot,
  previewNetting,
  pushSnapshot,
  restoreSnapshot,
  summarize,
  takeSnapshot,
} from '../src/utils/debtNetting.js';
import { SAMPLE_PHRASES, createSeedLedger } from '../src/data/seedData.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (err) {
    console.error(`FAIL  ${name}\n      ${err.message}`);
    process.exitCode = 1;
  }
}
const one = (text) => {
  const r = parseUtterance(text);
  assert.equal(r.actions.length, 1, `expected 1 action for "${text}", got ${r.actions.length}`);
  return r.actions[0];
};

console.log('Sample chips');
test('chip 1: multi-clause with offset', () => {
  const r = parseUtterance(SAMPLE_PHRASES[0]);
  assert.equal(r.actions.length, 2);
  const [rahul, priya] = r.actions;
  assert.deepEqual(
    [rahul.friend_name, rahul.direction, rahul.amount_inr, rahul.offset_inr, rahul.reason, rahul.offset_reason],
    ['Rahul', 'LENT', 600, 100, 'dinner', 'coffee'],
  );
  assert.deepEqual([priya.friend_name, priya.direction, priya.amount_inr, priya.reason], ['Priya', 'BORROWED', 200, 'cab']);
  assert.equal(r.needsReview, false);
  const preview = previewNetting(r.actions, { Rahul: 0, Priya: 0 });
  assert.equal(preview[0].headline, 'Rahul: +₹500 net owed to you (₹600 lent for dinner minus ₹100 coffee offset)');
  assert.equal(preview[1].headline, 'Priya: -₹200 owed by you (₹200 borrowed for cab)');
});
test('chip 2: settlement by friend', () => {
  const a = one(SAMPLE_PHRASES[1]);
  assert.deepEqual([a.friend_name, a.direction, a.amount_inr, a.settled_by, a.reason], ['Aryan', 'SETTLED', 300, 'friend', 'UPI settle']);
  assert.equal(a.ambiguities.length, 0);
});
test('chip 3: equal split, I paid', () => {
  const r = parseUtterance(SAMPLE_PHRASES[2]);
  assert.equal(r.actions.length, 2);
  for (const a of r.actions) {
    assert.equal(a.direction, 'SPLIT_OWED_TO_ME');
    assert.equal(a.amount_inr, 300);
    assert.equal(a.reason, 'Zomato biryani');
    assert.equal(a.ambiguities.length, 0);
  }
  assert.deepEqual(r.actions.map((a) => a.friend_name), ['Kabir', 'Rohan']);
});
test('chip 4: ambiguous name + confusable amount', () => {
  const a = one(SAMPLE_PHRASES[3]);
  assert.ok(a.ambiguities.includes('AMBIGUOUS_NAME'));
  assert.ok(a.ambiguities.includes('AMBIGUOUS_AMOUNT'));
  assert.deepEqual(a.ambiguity_details.AMBIGUOUS_NAME.candidates, ['Aman', 'Aryan']);
  assert.deepEqual(a.ambiguity_details.AMBIGUOUS_AMOUNT.options, [50, 25]);
  assert.equal(a.direction, 'LENT');
  assert.equal(a.reason, 'chai');
  const fixed = resolveActionField(resolveActionField(a, { friend_name: 'Aryan' }), { amount_inr: 50 });
  assert.equal(fixed.ambiguities.length, 0);
});
test('chip 5: missing amount', () => {
  const a = one(SAMPLE_PHRASES[4]);
  assert.deepEqual([a.friend_name, a.direction, a.amount_inr, a.reason], ['Sneha', 'BORROWED', null, 'auto']);
  assert.deepEqual(a.ambiguities, ['MISSING_AMOUNT']);
});

console.log('Guardrails');
test('unclear direction: "Rahul 400 chai"', () => {
  const a = one('Rahul 400 chai');
  assert.deepEqual(a.ambiguities, ['UNCLEAR_DIRECTION']);
  assert.equal(a.amount_inr, 400);
});
test('phonetic near-match: "Arman ko 200 diye"', () => {
  const a = one('Arman ko 200 diye');
  assert.ok(a.ambiguities.includes('AMBIGUOUS_NAME'));
  assert.ok(a.ambiguity_details.AMBIGUOUS_NAME.candidates.includes('Aman'));
  assert.ok(a.ambiguity_details.AMBIGUOUS_NAME.candidates.includes('Aryan'));
});
test('"ke liye" is not the verb "liye"', () => {
  assert.equal(one('Kabir ko 150 diye petrol ke liye').direction, 'LENT');
  assert.equal(one('Rahul ke liye 500 diye').direction, 'LENT');
});
test('split without a payer is held for review', () => {
  const r = parseUtterance('Split 600 with Sneha');
  assert.ok(r.actions[0].ambiguities.includes('UNCLEAR_DIRECTION'));
  assert.equal(r.actions[0].amount_inr, 300);
});
test('no transaction found', () => {
  assert.equal(parseUtterance('hello yaar').error, 'NO_ACTION');
  assert.equal(parseUtterance('   ').error, 'EMPTY');
});

console.log('Numbers');
const amountCases = [
  ['Rahul ko do sau diye', 200],
  ['Rahul ko paanch sau diye', 500],
  ['Rahul ko hazaar diye', 1000],
  ['Rahul ko sau rupaye diye', 100],
  ['Rahul ko dedh sau diye', 150],
  ['Rahul ko saadhe teen sau diye', 350],
  ['Rahul ko do hazaar paanch sau diye', 2500],
  ['Rahul ko 1,500 diye', 1500],
  ['Rahul ko ₹2k diye', 2000],
  ['I gave Rahul five hundred', 500],
  ['I gave Rahul twenty five rupees', 25],
  ['Rahul ko 500 de do', 500],
];
for (const [text, expected] of amountCases) {
  test(`${text} -> ${expected}`, () => assert.equal(one(text).amount_inr, expected));
}

console.log('Directions');
const directionCases = [
  ['Rahul ne mujhe 500 diye', 'BORROWED'],
  ['Rahul ne mujhse 500 liye', 'LENT'],
  ['Priya se 200 liye', 'BORROWED'],
  ['Rahul ko 500 bheja', 'LENT'],
  ['Rahul ko 500 dene hain', 'BORROWED'],
  ['Rahul se 500 lene hain', 'LENT'],
  ['I lent Rohan 250 for groceries', 'LENT'],
  ['Borrowed 300 from Sneha for recharge', 'BORROWED'],
  ['Kabir paid 150 for my cab', 'BORROWED'],
  ['Rohan owes me 120', 'LENT'],
  ['I owe Priya 90', 'BORROWED'],
  ['Aryan paid me back 300', 'SETTLED'],
  ['Priya ko 180 wapas kar diya', 'SETTLED'],
  ['राहुल को 600 दिया डिनर के लिए', 'LENT'],
];
for (const [text, expected] of directionCases) {
  test(`${text} -> ${expected}`, () => {
    const a = one(text);
    assert.equal(a.direction, expected);
    assert.ok(!a.ambiguities.includes('UNCLEAR_DIRECTION'));
  });
}
test('settlement payer', () => {
  assert.equal(one('Aryan paid me back 300').settled_by, 'friend');
  assert.equal(one('Priya ko 180 wapas kar diya').settled_by, 'me');
  assert.equal(one('I paid back Kabir 150').settled_by, 'me');
});
test('reasons', () => {
  assert.equal(one('I lent Rohan 250 for groceries').reason, 'groceries');
  assert.equal(one('Kabir ko 150 diye petrol ke liye').reason, 'petrol');
  assert.equal(one('Rahul ko 100 diye birthday cake ke liye').reason, 'birthday cake');
  assert.equal(one('Rahul ko 600 diya minus 100').offset_inr, 100);
});
test('two friends, one clause', () => {
  const r = parseUtterance('Rahul aur Priya ko 100 diye chai ke liye');
  assert.deepEqual(r.actions.map((a) => [a.friend_name, a.amount_inr, a.direction]), [
    ['Rahul', 100, 'LENT'],
    ['Priya', 100, 'LENT'],
  ]);
});

console.log('Netting engine');
test('seed balances', () => {
  const balances = computeBalances(createSeedLedger());
  assert.deepEqual(balances, { Rahul: 0, Priya: 0, Aryan: 450, Aman: 60, Kabir: -150, Rohan: 120, Sneha: -80 });
  assert.deepEqual(summarize(balances), { owed: 630, owe: 230, net: 400 });
});
test('existing debt is netted in the preview', () => {
  const preview = previewNetting(parseUtterance('Rahul ko 500 diye').actions, { Rahul: -200 });
  assert.equal(preview[0].headline, 'Rahul: +₹300 net owed to you (₹500 lent minus ₹200 existing debt netted)');
});
test('apply, then undo restores the exact snapshot', () => {
  const ledger = createSeedLedger();
  const snap = takeSnapshot(ledger, 'chips');
  let stack = pushSnapshot([], snap);
  let next = ledger;
  for (const phrase of [SAMPLE_PHRASES[0], SAMPLE_PHRASES[1], SAMPLE_PHRASES[2]]) {
    next = applyActions(next, parseUtterance(phrase, next.friends).actions, phrase).ledger;
  }
  assert.deepEqual(computeBalances(next), { Rahul: 500, Priya: -200, Aryan: 150, Aman: 60, Kabir: 150, Rohan: 420, Sneha: -80 });
  const popped = popSnapshot(stack);
  stack = popped.stack;
  const restored = restoreSnapshot(popped.snapshot);
  assert.deepEqual(computeBalances(restored), computeBalances(ledger));
  assert.equal(restored.transactions.length, ledger.transactions.length);
  assert.equal(stack.length, 0);
});
test('proposal changes the balance only after both approve', () => {
  let ledger = createSeedLedger();
  const tx = ledger.transactions.find((t) => t.friend === 'Aman');
  ledger = createProposal(ledger, { txId: tx.id, kind: 'EDIT', amount: 90, reason: 'xerox', proposedBy: 'me' });
  assert.equal(computeBalances(ledger).Aman, 60);
  assert.throws(() => approveProposal(ledger, ledger.proposals[0].id, 'me'));
  ledger = approveProposal(ledger, ledger.proposals[0].id, 'partner');
  assert.equal(computeBalances(ledger).Aman, 90);
  assert.equal(ledger.proposals[0].status, 'APPLIED');
});

console.log(process.exitCode ? '\nSome tests FAILED' : `\nAll ${passed} tests passed`);
