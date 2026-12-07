import Image from 'next/image';

// Each picture's own size, from its file in public/illustrations.
const sizes = {
  laptop: [500, 150],
  pencil: [300, 175],
  books: [360, 160],
  plant: [130, 222],
  flask: [106, 216],
  'books-plain': [141, 139],
  'laptop-plain': [386, 124],
  bookshelf: [199, 164],
  mug: [129, 115],
  'test-tubes': [178, 113],
  burner: [119, 171],
  microscope: [116, 190],
  lamp: [156, 201],
} as const;

export type IllustrationName = keyof typeof sizes;

// Decorative picture, so screen readers skip it. The caller sizes it with className.
export default function Illustration({ name, className }: { name: IllustrationName; className: string }) {
  const [width, height] = sizes[name];
  return <Image src={`/illustrations/${name}.svg`} alt="" width={width} height={height} className={className} />;
}
