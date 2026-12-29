import { SettingResetButton, SettingsRow } from "../components/settings/settingsLayout";
import { useSearchableSetting } from "../components/settings/settingsSearch";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../components/ui/select";
import { DEFAULT_READING_SIZE, type ReadingSize, useReadingSize } from "./readingSize";

const LABELS: Record<ReadingSize, string> = {
  small: "Small",
  default: "Default",
  large: "Large",
  larger: "Larger",
};
const SIZES = Object.keys(LABELS) as ReadingSize[];

export function ReadingSizeRow() {
  const searchableSetting = useSearchableSetting();
  const [size, setSize] = useReadingSize();
  return (
    <SettingsRow
      {...searchableSetting("reading-size")}
      description="Only the messages in a chat. Follows the interface font size."
      resetAction={
        size !== DEFAULT_READING_SIZE ? (
          <SettingResetButton
            ariaLabel="Reset message text size to default"
            onClick={() => setSize(DEFAULT_READING_SIZE)}
          />
        ) : null
      }
      control={
        <Select value={size} onValueChange={(next) => next && setSize(next as ReadingSize)}>
          <SelectTrigger size="sm" className="w-28 shrink-0" aria-label="Message text size">
            <SelectValue>{LABELS[size]}</SelectValue>
          </SelectTrigger>
          <SelectPopup align="end" alignItemWithTrigger={false}>
            {SIZES.map((value) => (
              <SelectItem hideIndicator key={value} value={value}>
                {LABELS[value]}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      }
    />
  );
}
