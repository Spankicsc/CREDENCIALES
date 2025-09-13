import { useState, useEffect } from "react";
import { Users, Sparkles, Eye, User, Check, Clock, X, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { Student, Template } from "@shared/schema";

interface StudentsDataProps {
  onPreview: (student: Student & { template?: Template }) => void;
  onCreateCredentials: () => void;
  refreshTrigger: number;
}

type DataType = 'estudiantes' | 'profesores';

export default function StudentsData({ onPreview, onCreateCredentials, refreshTrigger }: StudentsDataProps) {
  const [selectedTemplates, setSelectedTemplates] = useState<Record<number, number>>({});
  const [modifiedStudents, setModifiedStudents] = useState<number[]>([]);
  const [dataType, setDataType] = useState<DataType>('estudiantes');
  const [horizontalesGid, setHorizontalesGid] = useState<string>('');
  const [professorTemplates, setProfessorTemplates] = useState<Record<number, number>>({});
  const [selectedProfessors, setSelectedProfessors] = useState<number[]>([]);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: students, isLoading: studentsLoading } = useQuery<Student[]>({
    queryKey: ["/api/students", refreshTrigger],
  });

  // Clear all students when component first mounts
  useEffect(() => {
    const clearStudentsOnMount = async () => {
      try {
        console.log('Clearing all students on dashboard load');
        await fetch("/api/students/clear-all", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          }
        });
        // Invalidate students query to refresh the list
        queryClient.invalidateQueries({ queryKey: ["/api/students"] });
      } catch (error) {
        console.error('Failed to clear students on mount:', error);
      }
    };
    
    clearStudentsOnMount();
  }, []); // Run only once on mount

  const { data: templates } = useQuery<Template[]>({
    queryKey: ["/api/templates"],
  });

  // Query para cargar datos de profesores cuando sea necesario
  const { data: professorsData, isLoading: professorsLoading, error: professorsError } = useQuery({
    queryKey: ["/api/credentials/load", "horizontales", dataType, students?.[0]?.sheetsUrl],
    queryFn: async () => {
      const lastStudentSheetsUrl = students?.[0]?.sheetsUrl;
      console.log("Fetching professors data for URL:", lastStudentSheetsUrl);
      if (!lastStudentSheetsUrl) {
        console.log("No sheets URL found");
        return { credentials: [] };
      }
      
      const response = await apiRequest("POST", "/api/credentials/load", {
        sheetsUrl: lastStudentSheetsUrl,
        templateType: "horizontales",
        customGid: horizontalesGid.trim() || undefined
      });
      const result = await response.json();
      console.log("Professors data result:", result);
      return result;
    },
    enabled: dataType === 'profesores' && !!students?.[0]?.sheetsUrl,
    staleTime: 0, // Always refetch when switching
  });

  const updateStudentMutation = useMutation({
    mutationFn: async ({ studentId, templateId }: { studentId: number; templateId: number | null }) => {
      const response = await apiRequest("PUT", `/api/students/${studentId}`, { templateId });
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/students"] });
    },
  });



  const createCredentialsMutation = useMutation({
    mutationFn: async (studentIds: number[]) => {
      const response = await apiRequest("POST", "/api/credentials/create", { studentIds });
      return response.json();
    },
    onSuccess: (data) => {
      const successful = data.results.filter((r: any) => r.success).length;
      const failed = data.results.filter((r: any) => !r.success).length;
      
      if (successful > 0) {
        toast({
          title: "Credenciales enviadas",
          description: `${successful} credenciales enviadas exitosamente${failed > 0 ? `, ${failed} fallaron` : ''}.`,
        });
      } else if (failed > 0) {
        toast({
          title: "Error al enviar credenciales",
          description: `${failed} credenciales fallaron al enviarse.`,
          variant: "destructive",
        });
      }
      
      // Clear modified students after processing
      setModifiedStudents([]);
      
      // Refresh students data
      queryClient.invalidateQueries({ queryKey: ["/api/students"] });
      
      onCreateCredentials();
    },
    onError: () => {
      toast({
        title: "Error al enviar credenciales",
        description: "Hubo un problema al enviar las credenciales.",
        variant: "destructive",
      });
    },
  });

  const handleTemplateChange = (studentId: number, templateId: string) => {
    const numericTemplateId = (templateId && templateId !== "none") ? parseInt(templateId) : null;
    
    // Update local state
    if (numericTemplateId) {
      setSelectedTemplates(prev => ({
        ...prev,
        [studentId]: numericTemplateId
      }));
    } else {
      // Remove from selected templates if deselecting
      setSelectedTemplates(prev => {
        const newState = { ...prev };
        delete newState[studentId];
        return newState;
      });
    }
    
    // Mark this student as modified for webhook sending only if selecting a template
    if (numericTemplateId) {
      setModifiedStudents(prev => [...prev.filter(id => id !== studentId), studentId]);
    } else {
      // Remove from modified students if deselecting
      setModifiedStudents(prev => prev.filter(id => id !== studentId));
    }
    
    updateStudentMutation.mutate({
      studentId,
      templateId: numericTemplateId
    });
  };

  const handlePreview = (student: Student) => {
    const templateId = selectedTemplates[student.id] || student.templateId;
    const template = templates?.find(t => t.id === templateId);
    onPreview({ ...student, template });
  };

  const handleSelectAllByTemplate = (templateId: number) => {
    const studentsWithoutTemplate = students?.filter(student => 
      !student.templateId && !selectedTemplates[student.id]
    ) || [];
    
    studentsWithoutTemplate.forEach(student => {
      handleTemplateChange(student.id, templateId.toString());
    });
  };

  const handleDeselectAll = async () => {
    const studentsWithTemplates = students?.filter(student => 
      student.templateId || selectedTemplates[student.id]
    ) || [];
    
    if (studentsWithTemplates.length === 0) {
      toast({
        title: "No hay estudiantes con plantillas",
        description: "No se encontraron estudiantes con plantillas asignadas.",
        variant: "destructive",
      });
      return;
    }
    
    console.log("Students with templates:", studentsWithTemplates.length);
    console.log("Selected templates before:", selectedTemplates);
    
    // Clear all selected templates in local state
    setSelectedTemplates({});
    
    // Update each student in the database to remove template assignment
    const promises = studentsWithTemplates.map(student => {
      console.log("Updating student ID:", student.id, "to null");
      return updateStudentMutation.mutateAsync({
        studentId: student.id,
        templateId: null
      });
    });
    
    try {
      await Promise.all(promises);
      
      // Add all students to modified list so they can be processed
      const studentIds = studentsWithTemplates.map(s => s.id);
      setModifiedStudents(prev => [...new Set([...prev, ...studentIds])]);
      
      console.log("Modified students after deselect:", studentIds);
      
      toast({
        title: "Plantillas deseleccionadas",
        description: `Se deseleccionaron ${studentsWithTemplates.length} estudiantes exitosamente.`,
      });
    } catch (error) {
      console.error("Error deselecting templates:", error);
      toast({
        title: "Error al deseleccionar",
        description: "Hubo un problema al deseleccionar las plantillas.",
        variant: "destructive",
      });
    }
  };

  const handleProfessorTemplateChange = (professorRow: number, templateId: string) => {
    const numericTemplateId = templateId && templateId !== "none" ? parseInt(templateId, 10) : null;
    
    if (numericTemplateId) {
      setProfessorTemplates(prev => ({
        ...prev,
        [professorRow]: numericTemplateId
      }));
      setSelectedProfessors(prev => [...prev.filter(id => id !== professorRow), professorRow]);
    } else {
      setProfessorTemplates(prev => {
        const newTemplates = { ...prev };
        delete newTemplates[professorRow];
        return newTemplates;
      });
      setSelectedProfessors(prev => prev.filter(id => id !== professorRow));
    }
  };

  const handlePreviewProfessor = (professor: any) => {
    const templateId = professorTemplates[professor.row];
    const template = templates?.find(t => t.id === templateId);
    
    // Create a student-like object for preview
    const professorAsStudent = {
      id: professor.row,
      name: professor.nombre || professor.studentName,
      grade: professor.puesto || '',
      photoNumber: professor.numeroFoto || '',
      templateId: templateId,
      sheetsUrl: '',
      webhookSent: false,
      orientation: 'horizontal' as const,
      template
    };
    
    onPreview(professorAsStudent);
  };

  const handleSendProfessorsCredentials = async () => {
    if (selectedProfessors.length === 0) {
      toast({
        title: "Sin profesores seleccionados",
        description: "Selecciona al menos un profesor con plantilla.",
        variant: "destructive",
      });
      return;
    }

    console.log("Selected professors for webhook:", selectedProfessors);
    console.log("Professor templates:", professorTemplates);

    try {
      // Get professor data and prepare webhook payload
      const professorsToSend = selectedProfessors.map(professorRow => {
        const professor = professorsData?.credentials?.find((p: any) => p.row === professorRow);
        const templateId = professorTemplates[professorRow];
        const template = templates?.find(t => t.id === templateId);
        
        return {
          // Student data (empty for professors)
          studentName: '',
          grade: '',
          photoNumber: '',
          
          // Professor data
          nombre: professor?.nombre || professor?.studentName || '',
          puesto: professor?.puesto || '',
          matricula: professor?.matricula || '',
          lugarFecha: professor?.lugarFecha || '',
          numeroFoto: professor?.numeroFoto || '',
          
          // Template data
          templateName: template?.name || '',
          templateId: templateId,
          templateImageUrl: template?.imgbbUrl || '',
          orientation: template?.orientation || 'vertical',
          
          // Type indicator
          isHorizontalesTab: true
        };
      });

      // Send to webhook
      const webhookUrl = "https://hook.us1.make.com/uy9zulk91eyxzssniha264ohrpp1ihlc";
      
      for (const professor of professorsToSend) {
        const response = await fetch(webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(professor)
        });

        if (!response.ok) {
          throw new Error(`Error enviando profesor ${professor.nombre}: ${response.status}`);
        }
      }

      toast({
        title: "Credenciales enviadas exitosamente",
        description: `Se enviaron ${professorsToSend.length} credenciales de profesores al webhook.`,
      });

      // Clear selections after successful send
      setProfessorTemplates({});
      setSelectedProfessors([]);

    } catch (error) {
      console.error("Error sending professors to webhook:", error);
      toast({
        title: "Error al enviar credenciales",
        description: "Hubo un problema enviando las credenciales de profesores.",
        variant: "destructive",
      });
    }
  };

  const handleSelectAllProfessorsByTemplate = (templateId: number) => {
    const professorsWithoutTemplate = professorsData?.credentials?.filter((professor: any) => 
      !professorTemplates[professor.row]
    ) || [];
    
    professorsWithoutTemplate.forEach((professor: any) => {
      handleProfessorTemplateChange(professor.row, templateId.toString());
    });
  };

  const handleDeselectAllProfessors = () => {
    const professorsWithTemplates = professorsData?.credentials?.filter((professor: any) => 
      professorTemplates[professor.row]
    ) || [];
    
    if (professorsWithTemplates.length === 0) {
      toast({
        title: "No hay profesores con plantillas",
        description: "No se encontraron profesores con plantillas asignadas.",
        variant: "destructive",
      });
      return;
    }
    
    // Clear all selected templates in local state
    setProfessorTemplates({});
    setSelectedProfessors([]);
    
    toast({
      title: "Plantillas deseleccionadas",
      description: `Se deseleccionaron ${professorsWithTemplates.length} profesores exitosamente.`,
    });
  };

  const handleCreateCredentials = () => {
    if (dataType === 'profesores') {
      handleSendProfessorsCredentials();
    } else {
      // Only send webhooks for students that were modified in this session AND have templates
      const studentsToProcess = students?.filter(student => 
        modifiedStudents.includes(student.id) && 
        (selectedTemplates[student.id] || student.templateId)
      ) || [];
      
      console.log("Modified students:", modifiedStudents);
      console.log("Students to process:", studentsToProcess);
      console.log("Selected templates:", selectedTemplates);
      
      if (studentsToProcess.length === 0) {
        toast({
          title: "Sin estudiantes seleccionados",
          description: "Selecciona al menos un estudiante con plantilla.",
          variant: "destructive",
        });
        return;
      }

      createCredentialsMutation.mutate(studentsToProcess.map(s => s.id));
    }
  };



  // Update local state when students data changes
  useEffect(() => {
    if (students) {
      const newSelectedTemplates: Record<number, number> = {};
      students.forEach(student => {
        if (student.templateId) {
          newSelectedTemplates[student.id] = student.templateId;
        }
      });
      setSelectedTemplates(newSelectedTemplates);
    }
  }, [students]);

  const selectedCount = dataType === 'profesores' 
    ? selectedProfessors.length 
    : students?.filter(student => 
        modifiedStudents.includes(student.id) && 
        (selectedTemplates[student.id] || student.templateId)
      ).length || 0;

  if (studentsLoading) {
    return (
      <section className="mb-8">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <Users className="mr-2 text-primary" />
              Datos de Estudiantes
            </CardTitle>
            <CardDescription>Cargando datos de estudiantes...</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="animate-pulse">
              <div className="h-8 bg-gray-200 rounded mb-4"></div>
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-12 bg-gray-200 rounded"></div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </section>
    );
  }

  return (
    <section className="mb-8">
      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <div className="flex items-center space-x-4">
              <div>
                <CardTitle className="flex items-center">
                  <Users className="mr-2 text-primary" />
                  {dataType === 'estudiantes' ? 'Datos de Estudiantes' : 'Datos de Profesores'}
                </CardTitle>
                <CardDescription>
                  {dataType === 'estudiantes' 
                    ? 'Selecciona plantillas para cada estudiante'
                    : 'Visualiza los datos de profesores cargados desde la hoja Horizontales'
                  }
                </CardDescription>
              </div>
              <div className="flex items-center space-x-2">
                <label className="text-sm font-medium text-gray-600">Ver datos de:</label>
                <Select value={dataType} onValueChange={(value: DataType) => setDataType(value)}>
                  <SelectTrigger className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="estudiantes">📋 Estudiantes</SelectItem>
                    <SelectItem value="profesores">👨‍🏫 Profesores (Horizontales)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-600">
                {selectedCount} de {dataType === 'profesores' ? professorsData?.credentials?.length || 0 : students?.length || 0} seleccionados
              </span>

              <Button
                onClick={handleCreateCredentials}
                disabled={selectedCount === 0 || createCredentialsMutation.isPending}
              >
                <Sparkles className="mr-2 h-4 w-4" />
                {dataType === 'profesores' ? 'Enviar Credenciales Profesores' : 'Enviar Credenciales'}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {dataType === 'profesores' ? (
            professorsLoading ? (
              <div className="text-center py-8 text-gray-500">
                <Users className="mx-auto h-12 w-12 text-gray-300 mb-4 animate-spin" />
                <p>Cargando datos de profesores...</p>
              </div>
            ) : !professorsData?.credentials || professorsData.credentials.length === 0 ? (
              <div className="text-center py-8 text-gray-500 max-w-2xl mx-auto">
                <Users className="mx-auto h-12 w-12 text-gray-300 mb-4" />
                <p className="font-medium">No se encuentra la pestaña "Horizontales"</p>
                <div className="mt-4">
                  <Button 
                    onClick={() => {
                      console.log("Manual refresh triggered for professors");
                      queryClient.invalidateQueries({ queryKey: ["/api/credentials/load", "horizontales"] });
                    }}
                    variant="outline"
                    size="sm"
                  >
                    🔄 Buscar Profesores
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {templates && templates.length > 0 && (
                  <div className="mb-6 p-4 bg-purple-50 rounded-lg border border-purple-200">
                    <h3 className="text-sm font-medium text-purple-900 mb-3">Seleccionar Todo por Plantilla (Profesores)</h3>
                    <div className="flex flex-wrap gap-2">
                      {templates.map(template => (
                        <Button
                          key={template.id}
                          variant="outline"
                          size="sm"
                          onClick={() => handleSelectAllProfessorsByTemplate(template.id)}
                          className="text-xs"
                        >
                          <Check className="mr-1 h-3 w-3" />
                          {template.name}
                        </Button>
                      ))}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleDeselectAllProfessors}
                        className="text-xs bg-red-50 hover:bg-red-100 text-red-700 border-red-200"
                      >
                        <X className="mr-1 h-3 w-3" />
                        Deseleccionar Todo
                      </Button>
                    </div>
                  </div>
                )}
                
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Nombre
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Puesto
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Matrícula
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Lugar y Fecha
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Número de Foto
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Plantilla
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {professorsData.credentials.map((professor: any, index: number) => (
                        <tr key={professor.row || index} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center">
                              <div className="w-8 h-8 bg-purple-200 rounded-full flex items-center justify-center mr-3">
                                <User className="text-purple-600 h-4 w-4" />
                              </div>
                              <span className="text-sm font-medium text-gray-900">{professor.nombre || professor.studentName}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {professor.puesto || '-'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {professor.matricula || '-'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {professor.lugarFecha || '-'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {professor.numeroFoto || '-'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <Select
                              value={professorTemplates[professor.row]?.toString() || "none"}
                              onValueChange={(value) => handleProfessorTemplateChange(professor.row, value)}
                            >
                              <SelectTrigger className="w-40">
                                <SelectValue placeholder="Seleccionar plantilla" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">Sin plantilla</SelectItem>
                                {templates?.map((template) => (
                                  <SelectItem key={template.id} value={template.id.toString()}>
                                    {template.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center space-x-2">
                              {professorTemplates[professor.row] && (
                                <Button
                                  onClick={() => handlePreviewProfessor(professor)}
                                  size="sm"
                                  variant="outline"
                                  className="h-8 px-2"
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )
          ) : (
            // Vista de estudiantes (original)
            !students || students.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <Users className="mx-auto h-12 w-12 text-gray-300 mb-4" />
                <p>No hay datos de estudiantes</p>
                <p className="text-sm">Carga datos desde Google Sheets para comenzar</p>
              </div>
            ) : (
              <>
                {/* Seleccionar Todo Section */}
              {templates && templates.length > 0 && (
                <div className="mb-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
                  <h3 className="text-sm font-medium text-blue-900 mb-3">Seleccionar Todo por Plantilla</h3>
                  <div className="flex flex-wrap gap-2">
                    {templates.map(template => (
                      <Button
                        key={template.id}
                        variant="outline"
                        size="sm"
                        onClick={() => handleSelectAllByTemplate(template.id)}
                        className="text-xs"
                      >
                        <Check className="mr-1 h-3 w-3" />
                        {template.name}
                      </Button>
                    ))}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleDeselectAll}
                      className="text-xs bg-red-50 hover:bg-red-100 text-red-700 border-red-200"
                    >
                      <X className="mr-1 h-3 w-3" />
                      Deseleccionar Todo
                    </Button>
                  </div>
                </div>
              )}
              
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Nombre
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Grado y Grupo
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Número de Foto
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Plantilla
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Vista Previa
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Estado
                      </th>
                    </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {students.map((student) => {
                    const hasTemplate = selectedTemplates[student.id] || student.templateId;
                    return (
                      <tr key={student.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center">
                            <div className="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center mr-3">
                              <User className="text-gray-500 h-4 w-4" />
                            </div>
                            <span className="text-sm font-medium text-gray-900">{student.name}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {student.grade}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {student.photoNumber}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <Select
                            value={selectedTemplates[student.id]?.toString() || student.templateId?.toString() || "none"}
                            onValueChange={(value) => handleTemplateChange(student.id, value)}
                          >
                            <SelectTrigger className="w-48">
                              <SelectValue placeholder="Seleccionar plantilla" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">
                                <span className="text-gray-500 italic flex items-center">
                                  <Trash2 className="mr-2 h-3 w-3" />
                                  Quitar plantilla
                                </span>
                              </SelectItem>
                              {templates?.map((template) => (
                                <SelectItem key={template.id} value={template.id.toString()}>
                                  {template.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handlePreview(student)}
                            disabled={!hasTemplate}
                            className={hasTemplate ? "text-primary hover:text-primary" : "text-gray-400 cursor-not-allowed"}
                          >
                            <Eye className="mr-1 h-4 w-4" />
                            Ver
                          </Button>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                          {student.webhookSent ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                              <Check className="mr-1 h-3 w-3" />
                              Enviado
                            </span>
                          ) : hasTemplate ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
                              <Clock className="mr-1 h-3 w-3" />
                              Pendiente
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                              <X className="mr-1 h-3 w-3" />
                              Sin plantilla
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                </table>
                </div>
              </>
            )
          )}
        </CardContent>
      </Card>
    </section>
  );
}
