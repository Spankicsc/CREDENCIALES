import { useState } from "react";
import { FileSpreadsheet, Download } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

interface SheetsIntegrationProps {
  onSheetsLoaded: () => void;
}

export default function SheetsIntegration({ onSheetsLoaded }: SheetsIntegrationProps) {
  const [sheetsUrl, setSheetsUrl] = useState("");
  const { toast } = useToast();

  const loadSheetsMutation = useMutation({
    mutationFn: async (url: string) => {
      const response = await apiRequest("POST", "/api/sheets/load", { sheetsUrl: url });
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Datos cargados exitosamente",
        description: `Se cargaron ${data.length} estudiantes desde Google Sheets.`,
      });
      setSheetsUrl("");
      onSheetsLoaded();
    },
    onError: () => {
      toast({
        title: "Error al cargar datos",
        description: "Hubo un problema al cargar los datos de Google Sheets.",
        variant: "destructive",
      });
    },
  });

  const handleLoadSheets = () => {
    if (!sheetsUrl.trim()) return;
    loadSheetsMutation.mutate(sheetsUrl.trim());
  };

  return (
    <section className="mb-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <FileSpreadsheet className="mr-2 text-green-500" />
            Integración con Google Sheets
          </CardTitle>
          <CardDescription>
            Carga los datos de los estudiantes desde Google Sheets
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <Label htmlFor="sheetsUrl">URL de Google Sheets</Label>
                <Input
                  id="sheetsUrl"
                  type="url"
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  value={sheetsUrl}
                  onChange={(e) => setSheetsUrl(e.target.value)}
                  className="mt-2"
                />
              </div>
              <Button
                onClick={handleLoadSheets}
                disabled={!sheetsUrl.trim() || loadSheetsMutation.isPending}
                className="w-full bg-green-500 hover:bg-green-600"
              >
                <Download className="mr-2 h-4 w-4" />
                {loadSheetsMutation.isPending ? "Cargando..." : "Cargar Datos"}
              </Button>
            </div>

            <div className="bg-blue-50 rounded-lg p-4">
              <h3 className="font-medium text-blue-900 mb-2">Formato requerido:</h3>
              <ul className="text-sm text-blue-800 space-y-1">
                <li><strong>Columna B:</strong> Nombre del estudiante</li>
                <li><strong>Columna C:</strong> Grado y Grupo</li>
                <li><strong>Columna D:</strong> Número de Foto</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
