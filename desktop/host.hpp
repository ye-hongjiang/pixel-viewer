#pragma once
#include <filesystem>
#include <fstream>
#include <map>
#include <set>
#include <stdexcept>
#include <string>
#include <vector>
#include <nlohmann/json.hpp>
#ifdef _WIN32
#include <windows.h>
#else
#include <sys/stat.h>
#endif

namespace fs = std::filesystem;
using json = nlohmann::json;
using std::string;
using Paths = std::vector<string>;

// Paths enter this set only through a native picker or a native drop.
class Files {
    std::set<string> known;

    static bool local(const string& name) {
        return name.find('\0')==string::npos && fs::u8path(name).is_absolute();
    }
public:
    Paths selected(Paths paths) {
        for (const auto& name:paths) {
            if (!local(name)) throw std::runtime_error("Expected local files.");
        }
        known.insert(paths.begin(),paths.end());
        return paths;
    }
    json stat(const string& name) const {
        if (!known.count(name)) throw std::runtime_error("Please select this image again.");
        auto path=fs::u8path(name);
        if (!fs::is_regular_file(path) || fs::file_size(path)>256*1024*1024)
            throw std::runtime_error("Expected an image file up to 256 MiB.");
#ifdef _WIN32
        WIN32_FILE_ATTRIBUTE_DATA info;
        if (!GetFileAttributesExW(path.c_str(),GetFileExInfoStandard,&info))
            throw std::runtime_error("Cannot read file information.");
        auto t=info.ftLastWriteTime;
        auto ms=((int64_t(t.dwHighDateTime)<<32)+t.dwLowDateTime-116444736000000000LL)/10000.0;
#else
        struct ::stat s{};
        if (::stat(path.c_str(),&s)) throw std::runtime_error("Cannot read file information.");
        auto ms=s.st_mtim.tv_sec*1000.0+s.st_mtim.tv_nsec/1e6;
#endif
        return {{"name",path.filename().u8string()},{"size",fs::file_size(path)},{"lastModified",ms}};
    }
    string read(const json& args) const {
        auto name=args.at(2).get<string>();
        auto size=args.at(4).get<size_t>(), offset=args.at(5).get<size_t>();
        auto verify=[&]{
            auto info=stat(name);
            if (info["size"]!=size || info["lastModified"]!=args.at(3) || offset>=size)
                throw std::runtime_error("Image is still being written.");
        };
        verify();
        string bytes(std::min<size_t>(size-offset,3*1024*1024),'\0');
        std::ifstream input(fs::u8path(name),std::ios::binary);
        if (!input.seekg(offset).read(bytes.data(),bytes.size()))
            throw std::runtime_error("Cannot read the selected image.");
        verify();
        return bytes;
    }
};

// Both WebViews send the same fixed set of operations. No generic filesystem or shell API.
template<class UI>
void dispatch(UI& ui, const string& message) {
    int id=0;
    try {
        auto args=json::parse(message);
        id=args.at(0).get<int>();
        auto op=args.at(1).get<string>();
        json result=nullptr;
        if (op=="pick") result=ui.files.selected(ui.choose());
        else if (op=="stat") result=ui.files.stat(args.at(2).get<string>());
        else if (op=="read") result=ui.encode(ui.files.read(args));
        else if (op=="closed") { ui.quit(); return; }
        else ui.control(op,args);
        ui.send({id,std::move(result)});
    } catch (const std::exception& e) {
        ui.send({id,nullptr,e.what()});
    }
}
