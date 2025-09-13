import { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import { Upload, CloudUpload, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

export default function TemplateUpload() {
  const [templateName, setTemplateName] = useState("");
  const [orientation, setOrientation] = useState<"horizontal" | "vertical">("horizontal");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const uploadMutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const response = await apiRequest("POST", "/api/templates", formData);
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Plantilla subida exitosamente",
        description: "La plantilla ha sido guardada correctamente.",
      });
      setTemplateName("");
      setOrientation("horizontal");
      setSelectedFile(null);
      setUploadProgress(0);
      queryClient.invalidateQueries({ queryKey: ["/api/templates"] });
    },
    onError: () => {
      toast({
        title: "Error al subir plantilla",
        description: "Hubo un problema al guardar la plantilla.",
        variant: "destructive",
      });
    },
  });

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (file) {
      setSelectedFile(file);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "image/png": [".png"],
      "image/jpeg": [".jpg", ".jpeg"],
    },
    maxFiles: 1,
    maxSize: 10 * 1024 * 1024, // 10MB
  });

  const handleUpload = () => {
    if (!selectedFile || !templateName.trim()) return;

    const formData = new FormData();
    formData.append("image", selectedFile);
    formData.append("name", templateName.trim());
    formData.append("orientation", orientation);

    uploadMutation.mutate(formData);
  };

  const canUpload = selectedFile && templateName.trim() && !uploadMutation.isPending;

  return (
    <section className="mb-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Upload className="mr-2 text-primary" />
            Subir Plantilla
          </CardTitle>
          <CardDescription>
            Arrastra una imagen PNG o JPEG para crear una nueva plantilla
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Drag and Drop Area */}
            <div className="space-y-4">
              <div
                {...getRootProps()}
                className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
                  isDragActive
                    ? "border-primary bg-primary/10"
                    : "border-gray-300 bg-gray-50 hover:border-primary hover:bg-gray-100"
                }`}
              >
                <input {...getInputProps()} />
                <CloudUpload className="mx-auto h-12 w-12 text-gray-400 mb-4" />
                <p className="text-lg font-medium text-gray-700 mb-2">
                  {selectedFile ? selectedFile.name : "Arrastra tu imagen aquí"}
                </p>
                <p className="text-sm text-gray-500 mb-4">o haz clic para seleccionar</p>
                <Button variant="outline" size="sm">
                  <FolderOpen className="mr-2 h-4 w-4" />
                  Examinar archivos
                </Button>
                <p className="text-xs text-gray-400 mt-3">Formatos: PNG, JPEG (máx. 10MB)</p>
              </div>
            </div>

            {/* Template Name Input and Orientation */}
            <div className="space-y-4">
              <div>
                <Label htmlFor="templateName">Nombre de la plantilla</Label>
                <Input
                  id="templateName"
                  placeholder="Ej: Credencial Primaria 2024"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  className="mt-2"
                />
              </div>
              
              <div>
                <Label htmlFor="orientation">Orientación</Label>
                <Select value={orientation} onValueChange={(value: "horizontal" | "vertical") => setOrientation(value)}>
                  <SelectTrigger className="mt-2">
                    <SelectValue placeholder="Selecciona la orientación" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="horizontal">Horizontal</SelectItem>
                    <SelectItem value="vertical">Vertical</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Upload Progress */}
              {uploadMutation.isPending && (
                <div>
                  <Progress value={uploadProgress} className="mb-2" />
                  <p className="text-sm text-gray-600">Subiendo plantilla...</p>
                </div>
              )}

              <Button
                onClick={handleUpload}
                disabled={!canUpload}
                className="w-full"
              >
                <Upload className="mr-2 h-4 w-4" />
                Guardar Plantilla
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
