import {
  effectiveQuizQuestionCount,
  groupQuizQuestions,
  isValidQuizQuestionCount,
  normalizeBlockTag,
  pickRandomQuizQuestions,
  selectableQuizQuestionCount,
} from './quizQuestionCount';

describe('isValidQuizQuestionCount', () => {
  it.each([0, 1, 12])('accepts %p', (value) => {
    expect(isValidQuizQuestionCount(value)).toBe(true);
  });

  it.each([-1, 1.5, null, undefined, '', '3', Number.NaN])('rejects %p', (value) => {
    expect(isValidQuizQuestionCount(value)).toBe(false);
  });
});

describe('effectiveQuizQuestionCount', () => {
  it('returns 0 when the bank is empty', () => {
    expect(effectiveQuizQuestionCount(5, 0)).toBe(0);
  });

  it('returns requested when it is within the bank', () => {
    expect(effectiveQuizQuestionCount(3, 10)).toBe(3);
  });

  it('clamps to bank size when requested is larger', () => {
    expect(effectiveQuizQuestionCount(15, 12)).toBe(12);
  });
});

describe('question blocks', () => {
  const question = (id: string, blockTag: string | null = null) => ({ id, blockTag });

  it('normalizes tags and treats blank tags as untagged', () => {
    expect(normalizeBlockTag('  Stoichiometry  ')).toBe('stoichiometry');
    expect(normalizeBlockTag('   ')).toBeNull();
    expect(normalizeBlockTag(null)).toBeNull();
  });

  it('groups equivalent tags while keeping untagged questions independent', () => {
    const bank = [
      question('a1', ' Acids '),
      question('untagged-1'),
      question('a2', 'acids'),
      question('blank', '   '),
      question('b1', 'Bases'),
      question('untagged-2'),
    ];
    expect(groupQuizQuestions(bank).map((group) => group.map((q) => q.id))).toEqual([
      ['a1', 'a2'],
      ['untagged-1'],
      ['blank'],
      ['b1'],
      ['untagged-2'],
    ]);
    expect(selectableQuizQuestionCount(bank)).toBe(5);
  });

  it('never selects more than one question from a block and caps at the selectable count', () => {
    const bank = [
      question('acid-1', 'acids'),
      question('acid-2', 'ACIDS'),
      question('base-1', 'bases'),
      question('base-2', 'bases'),
      question('base-3', 'bases'),
    ];
    const randomInt = jest.fn(() => 0);
    expect(pickRandomQuizQuestions(bank, 20, randomInt)).toHaveLength(2);
    expect(pickRandomQuizQuestions(bank, 0, randomInt)).toEqual([]);
    expect(pickRandomQuizQuestions([], 3, randomInt)).toEqual([]);
  });

  it('randomizes within each block before shuffling the block representatives', () => {
    const bank = [
      question('acid-1', 'acids'),
      question('acid-2', 'acids'),
      question('acid-3', 'acids'),
      question('base-1', 'bases'),
      question('base-2', 'bases'),
      question('untagged'),
    ];
    const randomInt = jest.fn((upperBound: number) => (upperBound === 3 ? 2 : 0));
    const selected = pickRandomQuizQuestions(bank, 3, randomInt);
    expect(selected.map((q) => q.id).sort()).toEqual(['acid-3', 'base-1', 'untagged']);
    expect(randomInt).toHaveBeenCalledWith(3);
    expect(randomInt).toHaveBeenCalledWith(2);
  });

  it('can select different members of a single block', () => {
    const bank = [question('first', 'concept'), question('second', 'concept')];
    expect(pickRandomQuizQuestions(bank, 1, () => 0)[0].id).toBe('first');
    expect(pickRandomQuizQuestions(bank, 1, () => 1)[0].id).toBe('second');
  });

  it('keeps the existing independent shuffle behavior for untagged banks', () => {
    const bank = [question('a'), question('b'), question('c')];
    expect(pickRandomQuizQuestions(bank, 2, () => 0).map((q) => q.id)).toEqual(['b', 'c']);
  });

  it('does not mutate the source bank', () => {
    const bank = [question('a', 'one'), question('b', 'one'), question('c')];
    const before = [...bank];
    pickRandomQuizQuestions(bank, 2, () => 0);
    expect(bank).toEqual(before);
  });
});
