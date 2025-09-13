import { User } from "lucide-react";
import TemplateUpload from "@/components/template-upload";
import TemplateGallery from "@/components/template-gallery";
import SheetsIntegration from "@/components/sheets-integration";
import StudentsData from "@/components/students-data";
import PreviewModal from "@/components/preview-modal";
import ProgressSection from "@/components/progress-section";
import ResultsSection from "@/components/results-section";
import CredentialsDashboard from "@/components/credentials-dashboard";
import { useState } from "react";
import logoPath from "@assets/photo_5132356344307888349_x_1751577078034.jpg";

export default function Home() {
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [showProgress, setShowProgress] = useState(false);
  const [refreshStudents, setRefreshStudents] = useState(0);

  const handlePreview = (student: any) => {
    setSelectedStudent(student);
    setShowPreview(true);
  };

  const handleCreateCredentials = () => {
    setShowProgress(true);
  };

  const handleSheetsLoaded = () => {
    setRefreshStudents(prev => prev + 1);
  };

  return (
    <div className="bg-gray-50 min-h-screen">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-20">
            <div className="flex items-center">
              <img src={logoPath} alt="Credentialing Automation" className="h-14 w-14 object-contain ml-[11px] mr-[11px] mt-[13px] mb-[13px] pl-[-39px] pr-[-39px] pt-[-6px] pb-[-6px]" />
              <h1 className="text-xl font-semibold text-gray-900">Credentialing Automation</h1>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-600">Administrador</span>
              <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center">
                <User className="text-white text-sm" />
              </div>
            </div>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <TemplateUpload />
        <TemplateGallery />
        <SheetsIntegration onSheetsLoaded={handleSheetsLoaded} />
        <StudentsData 
          onPreview={handlePreview}
          onCreateCredentials={handleCreateCredentials}
          refreshTrigger={refreshStudents}
        />
        <ResultsSection />
        <CredentialsDashboard />
        {showProgress && <ProgressSection onComplete={() => setShowProgress(false)} />}
      </main>
      <PreviewModal
        student={selectedStudent}
        isOpen={showPreview}
        onClose={() => setShowPreview(false)}
      />
    </div>
  );
}
