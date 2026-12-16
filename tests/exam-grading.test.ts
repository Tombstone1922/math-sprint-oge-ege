import test from 'node:test';
import assert from 'node:assert/strict';
import { egeInfoTasks } from '../src/informatics/bank-ege.ts';
import { informaticsCorrect, informaticsReady } from '../src/informatics/courses.ts';
import { egePhysicsTasks, egePhysicsGroupTitle } from '../src/science/physics-ege.ts';

function orders(letters: string): string[] {
  return letters ? [...letters].flatMap(c => orders(letters.replace(c, '')).map(rest => c + rest)) : [''];
}

test('EGE 2: the displayed rows uniquely determine the order, independently of the generator', () => {
  const keys = orders('xyzw');
  const tasks = egeInfoTasks.filter(t => t.number === 2);
  assert.equal(keys.length, 24);
  assert.equal(tasks.length, 200);
  for (const t of tasks) {
    const table = t.figures[0];
    assert.ok(table.kind === 'table');
    assert.ok(table.rows.length, t.id);
    assert.deepEqual(table.headers, ['1', '2', '3', '4', 'F']);
    assert.equal(new Set(table.rows.map(row => row.slice(0,4).join(''))).size, table.rows.length);
    for (const row of table.rows) {
      assert.equal(row.length, 5);
      assert.ok(row.every(n => n === '1' || n === '0'));
    }
    const matches = keys.filter(order => table.rows.every(row => {
      const [x,y,z,w] = [...'xyzw'].map(c => Number(row[order.indexOf(c)]));
      return Number(x <= y && y <= z && z <= w) === Number(row[4]);
    }));
    assert.deepEqual(matches, [t.answer], t.id);
    assert.deepEqual(keys.filter(word => informaticsCorrect(t, word)), matches, t.id);
  }
});

test('EGE 15: check every x from the prompt, including the first counterexample below the minimum', () => {
  const tasks = egeInfoTasks.filter(t => t.number === 15);
  assert.equal(tasks.length, 200);
  for (const t of tasks) {
    const parts = t.prompt.match(/\[0; (\d+)\].*\((\d+) ≤ x ≤ (\d+)\).*x mod (\d+) = 0/);
    assert.ok(parts, t.id);
    const [end,lo,hi,d] = parts.slice(1).map(Number);
    const holds = (a: number) => {
      for (let x = 0; x <= end; x++) if (lo <= x && x <= hi && x % d === 0 && x > a) return false;
      return true;
    };
    const key = Number(t.answer);
    assert.ok(Number.isInteger(key) && key > 0 && holds(key) && !holds(key-1), t.id);
    assert.ok(!informaticsCorrect(t, '0') && informaticsCorrect(t, String(key)));
  }
  assert.equal(tasks[0].answer, '13');
});

test('EGE 25: the last group asks for a substring in each of the two prime factors', () => {
  const tasks = egeInfoTasks.filter(t => t.number === 25 && t.group === 10);
  assert.equal(tasks.length, 20);
  const primes = Array.from({length:479}, (_,i) => i+2).filter(n => {
    for (let j=2; j*j<=n; j++) if (n%j === 0) return false;
    return String(n).includes('10');
  });
  const products = primes.flatMap((p,i) => primes.slice(i).map(q => [p*q,p])).sort(([a],[b]) => a-b);
  for (const t of tasks) {
    assert.match(t.prompt, /последовательность цифр «10»/);
    assert.doesNotMatch(t.prompt, /цифра 10/);
    const bound = Number(t.prompt.match(/больше (\d+)/)![1]);
    assert.equal(t.answer, products.filter(([x]) => x>bound).slice(0,5).flat().join(' '));
  }
});

test('Integer lists require exact values and support spaces, semicolons and a Unicode minus', () => {
  for (const t of egeInfoTasks.filter(t => t.kind === 'pair')) {
    assert.match(t.answer, /^-?\d+( -?\d+)+$/, t.id);
    assert.ok(informaticsCorrect(t, t.answer.replaceAll(' ', '; ').replaceAll('-', '−')));
    const almost = t.answer.replace(' ', '.000000001 ');
    assert.equal(informaticsReady(t,almost), false, t.id);
    assert.equal(informaticsCorrect(t,almost), false, t.id);
  }
});

test('Physics 4: both forces have specified directions and opposite moments', () => {
  const tasks = egePhysicsTasks.filter(t => t.number === 4 && t.group%5 === 0);
  assert.equal(tasks.length, 40);
  for (const t of tasks) {
    assert.match(t.prompt, /обе силы направлены вниз/i);
    const [a,b,f,g] = t.prompt.match(/\d+/g)!.map(Number);
    assert.equal(t.value, Math.abs(a*f-b*g)/100, t.id);
  }
});

test('Physics 21: all five qualitative explanations have relevant self-checks', () => {
  const tasks = egePhysicsTasks.filter(t => t.number === 21);
  assert.equal(tasks.length, 200);
  for (const t of tasks) {
    assert.equal(t.written?.mode, 'explanation');
    assert.equal(t.written.criteria.length, 3);
    const criteria = t.written.criteria.map(x => x.detail).join(' ');
    assert.doesNotMatch(criteria, /численный результат|согласованными единицами/i);
    assert.match(criteria, [/мощност/i,/ёмкост/i,/Ленца/i,/отражени/i,/изображени/i][(t.group-1)%5]);
  }
});

test('Physics 5, 9 and 26: topic labels agree with the plot or the actual model', () => {
  let checked = 0;
  for (const t of egePhysicsTasks) {
    const name = egePhysicsGroupTitle(t.number,t.group);
    const branch = (t.group-1)%5;
    if (t.number === 5 && branch === 3) {
      assert.match(name, /скорост/i); assert.match(t.prompt, /скорост/i);
    } else if (t.number === 9 && [2,4].includes(branch)) {
      assert.match(name,/изобар|изохор/i); assert.match(t.prompt,/p–V/);
    } else if (t.number === 26 && branch >= 3) {
      assert.match(name, branch === 3 ? /тележк/i : /средняя скорость/i);
      assert.match(t.prompt, branch === 3 ? /тележк/i : /скорост/i);
    } else continue;
    checked++;
  }
  assert.equal(checked,200);
});
