import { useState } from 'preact/hooks';
import { Button } from '../../components/button.tsx';
import { Field } from '../../components/field.tsx';
import { PressOnly } from '../../components/form.tsx';
import { Select } from '../../components/select.tsx';
import { StatusFlag } from '../../components/status-flag.tsx';
import { Caption } from '../../components/text.tsx';
import { rangeText, settingToSend, type OvenControlView } from '../../cook/oven-control.ts';
import type { CookPage } from '../../cook/use-cook-page.ts';
import { formatHeat } from '../../format/measures.ts';

interface Props {
  oven: string;
  view: OvenControlView;
  page: CookPage;
}

/** Mode and temperature, then one button that says exactly what will be sent. */
function OvenForm({ oven, view, page, onSent }: Props & { onSent: () => void }) {
  const [mode, setMode] = useState(view.start.mode);
  const [temperature, setTemperature] = useState(view.start.temperature);
  const setting = settingToSend(view, { mode, temperature });
  const send = async () => {
    if (setting && (await page.orderOven(oven, setting))) onSent();
  };
  return (
    <PressOnly>
      <Select label="Mode" options={view.modes} selected={mode} onSelect={setMode} />
      <Field label="Temperature, °C" value={temperature} onInput={setTemperature} numeric />
      <Caption>{`${rangeText(view)} This turns the oven on. Check what is inside it first.`}</Caption>
      <Button kind="primary" cook disabled={page.saving || !setting} onPress={() => void send()}>
        {setting ? `Set ${view.name} to ${formatHeat(setting)}` : `Set ${view.name}`}
      </Button>
    </PressOnly>
  );
}

/** What opens: setting it, where that is possible, and stopping it. */
function OvenOrders({ onSent, ...props }: Props & { onSent: () => void }) {
  const { oven, view, page } = props;
  const stop = async () => {
    if (await page.orderOven(oven, { do: 'stop' })) onSent();
  };
  return (
    <>
      {view.blocked === null && <OvenForm {...props} onSent={onSent} />}
      <Button cook disabled={page.saving} onPress={() => void stop()}>
        {`Stop ${view.name}`}
      </Button>
      <Caption>It can take half a minute. The oven’s own button is quicker.</Caption>
    </>
  );
}

/** Nothing is sent by opening this. Only the buttons inside it send anything. */
function OpeningOrders(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        cook
        expanded={open}
        label={`Set or stop ${props.view.name}`}
        onPress={() => setOpen(!open)}
      >
        Set or stop
      </Button>
      {open && <OvenOrders {...props} onSent={() => setOpen(false)} />}
    </>
  );
}

export function SetOven(props: Props) {
  const { order, blocked, canStop } = props.view;
  return (
    <>
      {order && <StatusFlag {...order} />}
      {blocked && <Caption>{blocked}</Caption>}
      {canStop && <OpeningOrders {...props} />}
    </>
  );
}
