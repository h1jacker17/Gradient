import type { Book, Mode } from "../search";
import { Modal, type Open } from "../partials/UI";
import Answer from "../partials/Answer";
export type StudyProps = {
  id: string;
  book: Book;
  close: () => void;
  open: Open;
  run: (job: {
    mode: Mode;
    question: string;
    answer?: string;
  }) => Promise<void>;
  save: (b: Book) => Promise<boolean>;
};
export default function Study({ id, book, close, open }: StudyProps) {
  const entry = book.entries.find((e) => e.id === id);
  return (
    <Modal title="Студия" close={close}>
      {entry?.points.map((point, i) => (
        <Answer key={i} point={point} book={book} open={open} />
      ))}
    </Modal>
  );
}
