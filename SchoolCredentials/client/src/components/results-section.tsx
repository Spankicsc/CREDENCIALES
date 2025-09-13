import { ExternalLink, FileCheck, FolderOpen } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function ResultsSection() {
  const handleOpenDrive = () => {
    window.open("https://drive.google.com/drive/u/0/folders/1QQQkvioIL88R-bBGh6U_-nleI9jnP7Ul", "_blank");
  };

  return (
    <section className="mb-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <FileCheck className="mr-2 text-primary" />
            Resultados
          </CardTitle>
          <CardDescription>
            Accede a las credenciales creadas y descarga los archivos finalizados
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-6 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border border-blue-200">
            <div className="flex items-center mb-4 sm:mb-0">
              <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mr-4">
                <FolderOpen className="text-blue-600 h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-1">
                  Credenciales Finalizadas
                </h3>
                <p className="text-sm text-gray-600">
                  Encuentra todas las credenciales procesadas en Google Drive
                </p>
              </div>
            </div>
            <Button
              onClick={handleOpenDrive}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 flex items-center"
            >
              <ExternalLink className="mr-2 h-4 w-4" />
              Abrir Drive
            </Button>
          </div>
          
          <div className="mt-4 p-4 bg-gray-50 rounded-lg">
            <h4 className="font-medium text-gray-900 mb-2">Instrucciones:</h4>
            <ul className="text-sm text-gray-600 space-y-1">
              <li>• Las credenciales se procesan automáticamente después del envío del webhook</li>
              <li>• Los archivos aparecerán en la carpeta de Drive en unos minutos</li>
              <li>• Cada credencial incluye la foto del estudiante y la plantilla seleccionada</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}