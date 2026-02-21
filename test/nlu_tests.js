// Lightweight test script for NLU and booking flow.
// Usage: start the server (npm start) then run: node test/nlu_tests.js

const assert = require('assert');
const fetch = global.fetch || require('node-fetch');

async function post(msg) {
  const res = await fetch('http://localhost:3000/api/noor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: msg })
  });
  return res.json();
}

async function run() {
  console.log('Running NLU tests against http://localhost:3000');

  const r1 = await post('Find a doctor for skin rash');
  console.log('Test1 reply:', r1.assistant && r1.assistant.reply);
  assert(r1.assistant && (r1.assistant.intent === 'find_doctor' || (r1.assistant.reply && r1.assistant.reply.toLowerCase().includes('doctor'))));

  const r2 = await post('I have chest pain and shortness of breath');
  console.log('Test2 reply:', r2.assistant && r2.assistant.reply);
  assert(r2.assistant && r2.assistant.emergency === true, 'Emergency should be detected');

  const r3 = await post('Book appointment');
  console.log('Test3 reply:', r3.assistant && r3.assistant.reply);
  assert(r3.assistant && r3.assistant.requiredSlots && r3.assistant.requiredSlots.length > 0, 'Should ask for booking slots');

  console.log('All tests passed.');
}

run().catch(err => {
  console.error('Tests failed:', err);
  process.exit(1);
});
