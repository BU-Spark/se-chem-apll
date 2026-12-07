import { pickPictures } from './LessonDecor';

it('picks three different pictures, the same ones every time for a lesson', () => {
  const picked = pickPictures('cl-lesson-1');
  expect(new Set(picked).size).toBe(3);
  expect(pickPictures('cl-lesson-1')).toEqual(picked);
});

it('picks different pictures for different lessons', () => {
  expect(pickPictures('a')).not.toEqual(pickPictures('b'));
});
