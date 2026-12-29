export function combinar(readings:unknown[]):{productos:unknown[];extrasGlobales:unknown[];dudas:string[];tienda:Record<string,string>};
export function clave(value:unknown):string;
export function centimos(value:unknown,zero?:boolean):number|null;
export function estadosPublicacion(productos:unknown[]):{valid:boolean;duplicate:boolean}[];
export function categoriaAlta(producto:{categoria?:unknown}):string;
export function precioAlta(producto:unknown):number;
export function estadosAlta(productos:unknown[]):{valid:boolean;duplicate:boolean;price:number;pricePending:boolean;needsReview:boolean}[];
