import { useState } from "react";
import { format, parseISO } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface DatePickerProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  minDate?: string;
}

export function DatePicker({ id, label, value, onChange, minDate = "" }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const selected = value ? parseISO(value) : undefined;

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            className={cn(
              "h-11 w-full justify-start rounded-xl px-3 text-left font-medium shadow-none",
              !value && "text-muted-foreground",
            )}
          >
            <CalendarIcon className="text-primary" />
            {selected ? format(selected, "d MMM yyyy") : "Choose date"}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto rounded-2xl p-0" align="start">
          <Calendar
            mode="single"
            selected={selected}
            {...(selected ? { defaultMonth: selected } : {})}
            onSelect={(date) => {
              if (!date) return;
              onChange(format(date, "yyyy-MM-dd"));
              setOpen(false);
            }}
            initialFocus
            className="pointer-events-auto p-3"
            {...(minDate ? { disabled: (date: Date) => date < parseISO(minDate) } : {})}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}
