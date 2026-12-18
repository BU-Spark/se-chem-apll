import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NodeSearchPopup from './NodeSearchPopup';
import NodeEditPopup from './NodeEditPopup';

it('keeps quiz-only settings non-foundational when adding and editing a node', async () => {
  const user = userEvent.setup();
  const onSelect = jest.fn();
  const onSave = jest.fn();
  const node = {
    id: 'quiz',
    title: 'Assessment',
    nodeType: 'QUIZ_ONLY' as const,
    summary: null,
    quizBankCount: 4,
    quizSelectableCount: 2,
    checkpointCount: 0,
  };
  const { rerender } = render(<NodeSearchPopup nodes={[node]} onSelect={onSelect} onClose={jest.fn()} />);
  expect(screen.queryByText(/checkpoint/i)).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /Assessment.*Quiz Only/ }));
  expect(screen.queryByRole('checkbox', { name: 'Foundational' })).not.toBeInTheDocument();
  expect(screen.getByLabelText('Quiz questions')).toHaveValue(2);
  await user.type(screen.getByLabelText(/Pass threshold/), '75');
  await user.click(screen.getByRole('button', { name: 'Add to lesson' }));
  const settings = { passingPercent: '75', quizQuestionCount: '2', isRequired: false };
  expect(onSelect).toHaveBeenCalledWith({ node, ...settings });
  rerender(
    <NodeEditPopup
      title={node.title}
      quizOnly
      quizBankCount={4}
      initialIsRequired
      initialPassingPercent="75"
      initialQuizQuestionCount="2"
      onSave={onSave}
      onClose={jest.fn()}
    />
  );
  expect(screen.queryByRole('checkbox', { name: 'Foundational' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(onSave).toHaveBeenCalledWith(settings);
});
