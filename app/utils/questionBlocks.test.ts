import {
  questionContentKey,
  serializeCheckpointQuestionCreate,
  serializeQuestionCreate,
  validateNodeContent,
  type QuestionPayload,
} from './nodeContent';

const question: QuestionPayload = {
  sortOrder: 0,
  prompt: 'Choose an acid.',
  options: { type: 'multipleChoice', choices: ['HCl', 'NaCl'] },
  correctIndices: [0],
};

describe('quiz question block persistence', () => {
  it('accepts optional tags and trims them for storage without changing display casing', () => {
    expect(validateNodeContent({ quizQuestions: [{ ...question, blockTag: '  Acids  ' }] }, 'draft')).toBeNull();
    expect(validateNodeContent({ quizQuestions: [{ ...question, blockTag: null }] }, 'draft')).toBeNull();
    expect(serializeQuestionCreate({ ...question, blockTag: '  Acids  ' }).blockTag).toBe('Acids');
    expect(serializeQuestionCreate({ ...question, blockTag: '   ' }).blockTag).toBeNull();
  });

  it('rejects malformed tags and does not write quiz-only metadata to checkpoints', () => {
    expect(
      validateNodeContent({ quizQuestions: [{ ...question, blockTag: 42 as unknown as string }] }, 'draft')
    ).toMatch(/blockTag must be text/);
    expect(
      validateNodeContent(
        { checkpoints: [{ sortOrder: 0, timeOffsetSeconds: null, questions: [{ ...question, blockTag: 'acids' }] }] },
        'draft'
      )
    ).toMatch(/only supported in the quiz bank/);
    expect(serializeCheckpointQuestionCreate(question)).not.toHaveProperty('blockTag');
  });

  it('includes normalized tags in content comparisons while preserving untagged keys', () => {
    const untagged = questionContentKey(question);
    expect(questionContentKey({ ...question, blockTag: null })).toBe(untagged);
    expect(questionContentKey({ ...question, blockTag: '   ' })).toBe(untagged);
    expect(questionContentKey({ ...question, blockTag: ' Acids ' })).toBe(
      questionContentKey({ ...question, blockTag: 'acids' })
    );
    expect(questionContentKey({ ...question, blockTag: 'bases' })).not.toBe(untagged);
  });
});
