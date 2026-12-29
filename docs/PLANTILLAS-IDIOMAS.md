# Idiomas del editor y biblioteca de plantillas

La biblioteca y el editor usan los componentes habituales de idioma y claro/oscuro de Pide-Paga. Los seis idiomas admitidos comparten el mismo diccionario que el cliente. Están traducidos los controles, estado de guardado/publicación, aviso de superposición, mensajes de conflicto, etiquetas accesibles y registros de ejemplo. La vista del cliente conserva el selector visual, deshabilitado en la simulación; el selector de la barra superior controla todo el editor.

La traducción se limita a etiquetas de interfaz: el nombre de comercio real, sus textos editados y los valores almacenados en el diseño no se traducen ni cambian al seleccionar otro idioma. Los nombres de las plantillas maestras y datos ficticios sí son etiquetas de interfaz traducibles.

La prueba E2E `test/e2e/store-design.test.mjs` abre la biblioteca, selecciona inglés y navega al editor; cambia entre los seis idiomas con el pin desanclado, verifica los textos editados, comprueba vista móvil y confirmación de borrador conservada tras guardar.
