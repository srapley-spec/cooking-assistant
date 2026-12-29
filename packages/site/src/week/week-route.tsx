/** Days and shopping are two views on a phone, and side by side where there is room for both. */
import { useState } from 'preact/hooks';
import { useDetailFits } from '../components/use-detail-fits.ts';
import { useQuery } from '../query.ts';
import { WeekScreen } from '../screens/week/week.tsx';
import { WeekShoppingView } from '../screens/week/week-shopping.tsx';
import { useWeekPage, type OpenWeek, type WeekPage } from './use-week-page.ts';
import { useWeekShopping, type Scope } from './use-week-shopping.ts';

function Shopping({ week, page, scope }: { week: OpenWeek; page: WeekPage; scope: Scope }) {
  const { today, reload } = page;
  const shopping = useWeekShopping(week, scope, { today, onChanged: reload });
  return <WeekShoppingView shopping={shopping} />;
}

export function WeekRoute() {
  const page = useWeekPage();
  const fits = useDetailFits();
  const wanted = useQuery('view') === 'shopping' ? 'shopping' : 'days';
  const [to, setTo] = useState<string | null>(null);
  const [only, setOnly] = useState<string | null>(null);
  const scope = { to, setTo, only, setOnly };
  return (
    <WeekScreen
      page={page}
      shows={fits ? 'both' : wanted}
      narrow={fits ? { only, setOnly } : null}
      shopping={(week) => <Shopping week={week} page={page} scope={scope} />}
    />
  );
}
