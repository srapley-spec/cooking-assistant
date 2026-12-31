import { MakeMenuLink } from '../../components/make-menu-link.tsx';
import { MenuCard, type MenuCardProps } from '../../components/menu-card.tsx';
import type { View } from '../../library/filters.ts';

/** Menus in full, and the way to make another. */
export function Menus({ view, menus }: { view: View; menus: MenuCardProps[] }) {
  return (
    <>
      {view === 'menus' && <MakeMenuLink />}
      {menus.map((menu) => (
        <MenuCard key={menu.href} {...menu} />
      ))}
    </>
  );
}
