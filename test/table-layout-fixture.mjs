import { setup, owner } from './shop-fixture.mjs';

export const tableSlug = 'prueba-mesas';
export const path = '/tiendas/' + tableSlug + '/mesas';
export const tablePoint = '60ac3984-e0f2-4c0b-a65f-aa2431915041';
export const foreignPoint = '60ac3984-e0f2-4c0b-a65f-aa2431915042';
export const pickupPoint = '60ac3984-e0f2-4c0b-a65f-aa2431915043';
export async function tableFixture() {
  const fixture = setup();
  const { request, raw } = fixture;
  const now = Date.now();
  const first = await request('/auth/google', {}, now);
  const end = await request(
    '/auth/google/callback?code=fixture&state=' +
      new URL(first.headers.get('Location')).searchParams.get('state'),
    { headers: { Cookie: first.headers.getSetCookie()[0].split(';')[0] } },
    now,
    async () => ({ subject: 'table-owner', email: owner }),
  );
  const cookie = end.headers
    .getSetCookie()
    .find((c) => c.startsWith('__Host-noctiva-merchant='))
    .split(';')[0];
  raw.exec(`INSERT INTO stores(slug,name) VALUES ('${tableSlug}','Restaurante ficticio'),('otra-tienda','Otro restaurante'),('sin-mesas','Fermentos');
    INSERT INTO store_memberships(store_slug,google_subject,access_role) VALUES ('${tableSlug}','table-owner','owner'),('sin-mesas','table-owner','owner');
    INSERT INTO store_operating_settings(store_slug,directory_category) VALUES ('${tableSlug}','Restaurantes'),('otra-tienda','Restaurantes'),('sin-mesas','Fermentos');
    INSERT INTO delivery_points(id,store_slug,kind,code) VALUES ('${tablePoint}','${tableSlug}','table','MESA1'),('${foreignPoint}','otra-tienda','table','MESA2'),('${pickupPoint}','${tableSlug}','pickup','RECOGIDA');`);
  return { ...fixture, cookie, now };
}
