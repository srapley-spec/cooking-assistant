import { Button, LinkButton } from './button.tsx';
import { Card } from './card.tsx';
import './menu-card.css';
import { LinkRow, Rows, type LinkRowProps } from './rows.tsx';
import { Caption, Label, SectionTitle } from './text.tsx';

export interface CourseRows {
  id: string;
  name: string;
  count: string;
  open: boolean;
  toggle: () => void;
  dishes: LinkRowProps[];
}

export interface MenuCardProps {
  label: string;
  name: string;
  detail: string;
  /** Leads to the menu's own screen, where a meal is chosen from it. */
  href?: string;
  courses: CourseRows[];
}

function Course({ name, count, open, toggle, dishes }: CourseRows) {
  return (
    <section class="course">
      <Button expanded={open} onPress={toggle}>
        <span class="course__head">
          <span>{name}</span>
          <span class="caption">{count}</span>
        </span>
      </Button>
      {open && (
        <div class="course__dishes">
          <Rows>
            {dishes.map((dish) => (
              <LinkRow key={dish.href} {...dish} />
            ))}
          </Rows>
        </div>
      )}
    </section>
  );
}

/** A menu is always shown as the parent of its courses and dishes, never beside them in a list. */
export function MenuCard({ label, name, detail, href, courses }: MenuCardProps) {
  return (
    <Card>
      <Label>{label}</Label>
      <SectionTitle>{name}</SectionTitle>
      {detail && <Caption>{detail}</Caption>}
      {href && (
        <LinkButton kind="primary" href={href} label={`Open the menu: ${name}`}>
          Open the menu
        </LinkButton>
      )}
      {courses.map((course) => (
        <Course key={course.id} {...course} />
      ))}
    </Card>
  );
}
