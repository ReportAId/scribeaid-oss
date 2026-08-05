# UI Components

This folder contains UI components based on shadcn/ui.

## Combobox

The Combobox component provides an autocomplete input that displays a list of options.

### Installation

The Combobox requires the following dependencies:

- `@radix-ui/react-popover`
- `@radix-ui/react-dialog`
- `cmdk`
- `lucide-react`

### Basic Usage

```tsx
import { Combobox } from "@/components/ui/combobox";

const options = [
  { value: "apple", label: "Apple" },
  { value: "banana", label: "Banana" },
  { value: "orange", label: "Orange" },
];

export default function MyComponent() {
  const [fruit, setFruit] = React.useState("");

  return (
    <Combobox
      items={options}
      value={fruit}
      onValueChange={setFruit}
      placeholder="Select a fruit..."
    />
  );
}
```

### Props

The Combobox component accepts the following props:

| Prop                | Type                                 | Description                                      |
| ------------------- | ------------------------------------ | ------------------------------------------------ |
| `items`             | `{ value: string; label: string }[]` | Array of items to display in the combobox        |
| `placeholder`       | `string`                             | Text displayed when no item is selected          |
| `searchPlaceholder` | `string`                             | Placeholder for the search input                 |
| `emptyMessage`      | `string`                             | Message displayed when no items match the search |
| `value`             | `string`                             | Current selected value                           |
| `onValueChange`     | `(value: string) => void`            | Callback function when value changes             |
| `disabled`          | `boolean`                            | Whether the combobox is disabled                 |
| `className`         | `string`                             | Additional CSS class for the command component   |
| `triggerClassName`  | `string`                             | Additional CSS class for the trigger button      |
| `contentClassName`  | `string`                             | Additional CSS class for the popover content     |

### Example with Form

```tsx
import { Combobox } from "@/components/ui/combobox";

const languages = [
  { value: "en", label: "English" },
  { value: "fr", label: "French" },
  { value: "es", label: "Spanish" },
  { value: "de", label: "German" },
  { value: "it", label: "Italian" },
];

export default function LanguageSelector() {
  const [language, setLanguage] = React.useState("en");

  const handleSubmit = (e) => {
    e.preventDefault();
    console.log("Selected language:", language);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="space-y-2">
        <label className="text-sm font-medium">Language</label>
        <Combobox
          items={languages}
          value={language}
          onValueChange={setLanguage}
          placeholder="Select language..."
        />
        <p className="text-sm text-muted-foreground">
          This is the language that will be used in the dashboard.
        </p>
      </div>
      <button
        type="submit"
        className="bg-primary text-primary-foreground hover:bg-primary/90 px-4 py-2 rounded-md"
      >
        Save
      </button>
    </form>
  );
}
```
