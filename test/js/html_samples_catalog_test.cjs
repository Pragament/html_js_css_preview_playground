const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const samples = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../samples.json'), 'utf8'));
test('samples cover all classes and languages and preserve the two original quizzes', () => {
    assert.equal(samples.length, 83);
    assert.equal(new Set(samples.map(s => s.id)).size, samples.length);
    assert(samples.find(s => s.id === 'multiplication-details').html.includes('<details>'));
    assert(samples.find(s => s.id === 'multiplication-hover').html.includes('button:hover span'));
    for (const grade of [6, 7, 8, 9]) for (const language of ['HTML', 'CSS', 'JavaScript']) {
        assert(samples.filter(s => s.classLevels.includes(grade) && s.category === language).length >= 6);
    }
});
test('each sample has runnable source and complete learning metadata', () => {
    for (const sample of samples) {
        for (const key of ['id', 'title', 'badge', 'category', 'description', 'html', 'css', 'js']) assert.equal(typeof sample[key], 'string');
        assert(sample.html.trim());
        assert(sample.subject && sample.topics.length);
        assert([1, 2].includes(sample.difficulty));
        assert.doesNotThrow(() => new Function(sample.js), sample.id);
    }
});

test('nine maths topics use minimal curriculum HTML and explicit filter metadata without JavaScript', () => {
    const topics = ['Multiples', 'Common multiples', 'LCM', 'Factors', 'Common factors', 'HCF',
        'Prime and composite numbers', 'Co-prime numbers', 'Prime factorisation'];
    const maths = samples.filter(sample => sample.id.startsWith('maths-'));
    assert.deepEqual(maths.map(sample => sample.topics[0]), topics);
    const allowedTags = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'hr', 'br', 'pre',
        'b', 'em', 'i', 'small', 'strong', 'sub', 'sup', 'ins', 'del', 'mark', 'table', 'tr', 'th', 'td', 'ul', 'ol', 'li']);
    const allowedProperties = new Set(['background-color', 'color', 'font-family', 'font-size', 'text-align']);
    for (const sample of maths) {
        assert.equal(sample.js, '');
        assert.equal(sample.css, '');
        assert.deepEqual(sample.jsIdentifiers, []);
        assert(sample.html.split('\n').length <= 3, sample.id);
        const tags = [...new Set([...sample.html.matchAll(/<([a-z][a-z0-9]*)\b/g)].map(m => m[1]))].sort();
        assert(tags.every(tag => allowedTags.has(tag)), sample.id);
        assert.deepEqual(sample.htmlTags, tags);
        const properties = [...new Set([...sample.html.matchAll(/style="([^"]*)"/g)]
            .flatMap(m => m[1].split(';').filter(v => v.trim()).map(v => v.split(':')[0].trim())))].sort();
        assert(properties.every(property => allowedProperties.has(property)), sample.id);
        assert.deepEqual(sample.cssProperties, properties);
        assert(!/\son\w+\s*=/i.test(sample.html), sample.id);
    }
});
