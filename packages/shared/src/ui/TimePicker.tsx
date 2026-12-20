import { useCallback, type ReactNode } from 'react';
import {
  Button,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
} from 'react-aria-components';

const times = Array.from({ length: 96 }, (_, index) => {
  const minutes = index * 15;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
});

/** An accessible time dropdown with quarter-hour choices, styled with the club theme. */
export function TimePicker({
  describedBy,
  disabled = false,
  invalid = false,
  label,
  onChange,
  value,
}: {
  describedBy?: string;
  disabled?: boolean;
  invalid?: boolean;
  label: ReactNode;
  onChange: (value: string) => void;
  value: string;
}) {
  const scrollToSelection = useCallback((list: HTMLDivElement | null) => {
    if (!list) return;

    const frame = requestAnimationFrame(() => {
      const selected = list.querySelector('[role="option"][aria-selected="true"]');
      if (!selected) return;

      const option = selected.getBoundingClientRect();
      const viewport = list.getBoundingClientRect();
      list.scrollTop += option.top - viewport.top - (list.clientHeight - option.height) / 2;
    });

    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <Select
      value={value}
      onChange={(key) => {
        if (key !== null) onChange(String(key));
      }}
      isDisabled={disabled}
      isInvalid={invalid}
      isRequired
      aria-describedby={describedBy}
      className="group min-w-0"
    >
      <Label className="block">{label}</Label>
      <Button className="mt-1 flex w-full items-center justify-between rounded-sm border border-line bg-white p-2 text-left group-data-invalid:border-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-light disabled:cursor-not-allowed disabled:opacity-50">
        <SelectValue />
        <span aria-hidden="true">▾</span>
      </Button>
      <Popover className="w-(--trigger-width) rounded-sm border border-line bg-white shadow-lg">
        <ListBox ref={scrollToSelection} className="max-h-64 overflow-auto p-1 outline-none">
          {times.map((time) => (
            <ListBoxItem
              key={time}
              id={time}
              textValue={time}
              className="cursor-pointer rounded-sm px-3 py-2 outline-none data-focused:bg-accent-light data-selected:bg-brand data-selected:text-white"
            >
              {time}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}
