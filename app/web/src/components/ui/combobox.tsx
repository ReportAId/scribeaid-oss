"use client";

import * as React from "react";
import { Check, ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "./button";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./command";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";

export interface ComboboxItem {
  value: string;
  label: string;
}

interface ComboboxProps {
  items: ComboboxItem[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
  contentClassName?: string;
  allowFreeText?: boolean;
  freeTextButtonLabel?: (value: string) => string;
}

const ITEM_HEIGHT = 36;

function sortItemsWithSelectedFirst(
  items: ComboboxItem[],
  selectedItem: ComboboxItem,
): ComboboxItem[] {
  const result: ComboboxItem[] = [selectedItem];
  for (const item of items) {
    if (item.value !== selectedItem.value) {
      result.push(item);
    }
  }
  return result;
}

const MemoizedCommandItem = React.memo(function MemoizedCommandItem({
  item,
  isSelected,
  onSelect,
}: {
  item: ComboboxItem;
  isSelected: boolean;
  onSelect: (value: string) => void;
}) {
  return (
    <CommandItem
      value={item.value}
      onSelect={onSelect}
      style={{ height: ITEM_HEIGHT }}
    >
      <Check
        className={cn("mr-2 h-4 w-4", isSelected ? "opacity-100" : "opacity-0")}
      />
      <span className="block truncate" title={item.label}>
        {item.label}
      </span>
    </CommandItem>
  );
});

export function Combobox({
  items,
  placeholder = "Select an option",
  searchPlaceholder = "Search...",
  emptyMessage = "No item found.",
  value,
  onValueChange,
  disabled = false,
  className,
  triggerClassName,
  contentClassName,
  allowFreeText = false,
  freeTextButtonLabel = (value) => `Search for "${value}"`,
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const selectedValue = value !== undefined ? value : "";

  const selectedItem = React.useMemo(() => {
    return items.find(
      (item) =>
        item.value.toLocaleLowerCase() === selectedValue.toLocaleLowerCase(),
    );
  }, [items, selectedValue]);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    setSearchValue("");
  };

  const handleSelect = React.useCallback(
    (currentValue: string) => {
      const newValue = currentValue === selectedValue ? "" : currentValue;
      onValueChange?.(newValue);
      handleOpenChange(false);
    },
    [selectedValue, onValueChange],
  );

  const [searchValue, setSearchValue] = React.useState("");

  const renderedValue = React.useMemo(() => {
    if (allowFreeText && selectedValue && !selectedItem) {
      return selectedValue;
    }
    return (
      selectedItem?.label ?? (
        <span className="text-muted-foreground">{placeholder}</span>
      )
    );
  }, [allowFreeText, selectedValue, selectedItem, placeholder]);

  const sortedItems = React.useMemo(() => {
    const itemsToSort = !selectedItem
      ? items
      : sortItemsWithSelectedFirst(items, selectedItem);
    // Deduplicate by value while preserving order
    const seen = new Set<string>();
    const unique: ComboboxItem[] = [];
    for (const item of itemsToSort) {
      const key = item.value.toLocaleLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(item);
      }
    }
    return unique;
  }, [items, selectedItem]);

  const showFreeSearch = allowFreeText && searchValue.length > 0;
  const showPreviousFreeSearch =
    allowFreeText &&
    !showFreeSearch &&
    !selectedItem &&
    selectedValue.length > 0;

  const freeTextLabel = React.useMemo(() => {
    return freeTextButtonLabel(searchValue);
  }, [freeTextButtonLabel, searchValue]);

  // Move filtering out of cmdk to preserve behavior and enable virtualization
  const filteredItems = React.useMemo(() => {
    const search = searchValue.toLowerCase();
    const source = sortedItems;
    if (!search) return source;
    return source.filter((item) =>
      (item.value + " " + item.label).toLowerCase().includes(search),
    );
  }, [sortedItems, searchValue]);

  // Virtualizer setup: CommandList is the scroll parent
  const parentRef = useRef<HTMLDivElement | null>(null);
  const rowVirtualizer = useVirtualizer({
    count: filteredItems.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ITEM_HEIGHT,
    overscan: 8,
  });

  // Attach scroll parent and measure when the list node mounts/updates
  const setParentRef = (node: HTMLDivElement | null) => {
    parentRef.current = node;
    if (!node) return;
    const id = requestAnimationFrame(() => rowVirtualizer.measure());
    return () => cancelAnimationFrame(id);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "w-full justify-between border-gray-200 bg-white hover:bg-white font-normal",
            triggerClassName,
          )}
          disabled={disabled}
        >
          {renderedValue}
          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className={cn("p-0", contentClassName)}>
        <Command className={className} shouldFilter={false}>
          <CommandInput
            placeholder={searchPlaceholder}
            onValueChange={setSearchValue}
          />
          <CommandList ref={setParentRef}>
            {filteredItems.length === 0 ? (
              <div className="py-2 px-4">
                {allowFreeText ? (
                  <Button
                    variant="ghost"
                    className="w-full justify-start"
                    onClick={() => handleSelect(searchValue)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        handleSelect(searchValue);
                      }
                    }}
                  >
                    {freeTextButtonLabel(searchValue)}
                  </Button>
                ) : (
                  emptyMessage
                )}
              </div>
            ) : (
              <CommandGroup>
                {showFreeSearch && (
                  <CommandItem value={searchValue} onSelect={handleSelect}>
                    <Check className="mr-2 h-4 w-4 opacity-0" />
                    {freeTextLabel}
                  </CommandItem>
                )}
                {showPreviousFreeSearch && (
                  <CommandItem value={selectedValue} onSelect={handleSelect}>
                    <Check className="mr-2 h-4 w-4" />
                    {selectedValue}
                  </CommandItem>
                )}

                {filteredItems.length > 0 && (
                  <div
                    style={{ height: rowVirtualizer.getTotalSize() }}
                    className="relative"
                  >
                    {rowVirtualizer.getVirtualItems().map((vi) => {
                      const it = filteredItems[vi.index];
                      return (
                        <div
                          key={it.value}
                          className="absolute left-0 right-0"
                          style={{ transform: `translateY(${vi.start}px)` }}
                        >
                          <MemoizedCommandItem
                            item={it}
                            isSelected={selectedItem?.value === it.value}
                            onSelect={handleSelect}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
