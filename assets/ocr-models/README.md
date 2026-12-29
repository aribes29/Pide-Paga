# Modelos OCR alojados en Pide-Paga

Modelos LSTM compactos de Tesseract, español (spa), catalán (cat), inglés (eng), del repositorio oficial https://github.com/tesseract-ocr/tessdata_fast, etiqueta anotada 4.1.0, commit `65727574dfcd264acbb0c3e07860e4e9e9b22185`. Licencia Apache 2.0 adjunta. Los archivos .traineddata se comprimieron con gzip -n -9; la compilación comprueba sus SHA-256 antes de empaquetarlos. No se descargan modelos de terceros en tiempo de ejecución.

Para Tesseract.js y PDF.js se usan versiones exactas en package-lock.json; sus licencias y las de decodificadores PDF se sirven con los recursos de OCR. No se envían documentos a servicios externos.
