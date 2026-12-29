import { SCREENS } from './app.tsx';
import { routeAt } from './routes.ts';
import { ServicesContext, type Services } from './services.ts';

/** The screen for the address the services give. */
export function App({ services }: { services: Services }) {
  const Screen = SCREENS[routeAt(services.address.path) ?? 'home'];
  return (
    <ServicesContext.Provider value={services}>
      <Screen />
    </ServicesContext.Provider>
  );
}
